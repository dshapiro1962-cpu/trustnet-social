// ═══════════════════════════════════════════════════════════════════════════
// search-prefix-sim — what you type in Saved's search does not vanish
// (v0.104.4).
//
// dan, 8 Nov 2026: "the search recommendations doesnt work". The audit found
// how, in the code, on both sides:
//   - the app shows the names that START with what you type, then 0.6s later
//     takes the server's answer as FINAL (v0.37.0, "one authority");
//   - the server's AI step may say nothing fits a half-typed word, and its
//     safety net for names wanted WHOLE words - so "mas" showed Masseria
//     Moroseta and then "No matches" while it sat in Saved;
//   - and when the AI step FAILED, the server sent the top of the whole
//     library, relevant or not, which the app also took as final.
// Now: the server's net takes the start of each word (3 letters or more), a
// failed AI step returns only what literally matches, and the app never hides
// a thing whose name or place starts with what you typed.
//
// SECTION 1 runs the REAL blocks of search-library/index.ts (the pick and the
// name net, lifted at run time - plain JavaScript, like search-namenet-sim).
// SECTION 2 runs the REAL app in Chrome, typing into Saved's search while the
// server answers three ways: nothing fits / the AI step failed / by meaning.
// The AI's own choices cannot run here (its key is a Supabase secret); what
// the app and the net do with each kind of answer can.
//
//   node search-prefix-sim.js         live, must PASS
//   node search-prefix-sim.js --old   fn-pre-search-prefix/ + pre-v0.104.4/, must FAIL
// ═══════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const OLD = process.argv.indexOf('--old') > -1;
const REPO = path.join(__dirname, '..');
const fnFile = OLD ? path.join(__dirname, 'fn-pre-search-prefix', 'search-library.index.ts') : path.join(REPO, 'supabase', 'functions', 'search-library', 'index.ts');
const appFile = OLD && fs.existsSync(path.join(__dirname, 'pre-v0.104.4', 'index.html')) ? path.join(__dirname, 'pre-v0.104.4', 'index.html') : path.join(REPO, 'web', 'index.html');

let pass = 0, fail = 0;
const ck = (n, c, x) => {
  if (c) { pass++; console.log('  ok    ' + n); }
  else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 300))); }
};
console.log('\n── search keeps what you type ── ' + (OLD ? 'BASELINE (must FAIL)' : 'live') + ' ──');

// ── 1 · the server's pick and name net, the real blocks ────────────────────
console.log('\n── 1 · the server (search-library), its real code ──\n');
const src = fs.readFileSync(fnFile, 'utf8').replace(/\r\n/g, '\n');
const core = fs.readFileSync(path.join(REPO, 'supabase', 'functions', '_shared', 'enrich_core.ts'), 'utf8').replace(/\r\n/g, '\n');
const normBody = core.slice(core.indexOf('{', core.indexOf('export function norm(')) + 1, core.indexOf('}', core.indexOf('export function norm(')));
const norm = new Function('s', normBody);
const a = src.indexOf('  let pick = order');
const ifAt = src.indexOf('if (!pick.length) {', a);
let depth = 0, end = -1;
for (let i = src.indexOf('{', ifAt); i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') { depth--; if (depth === 0) { end = i; break; } } }
let run = null;
try { run = new Function('order', 'candidates', 'limit', 'query', 'norm', src.slice(a, end + 1).replace(/^\s*\/\/.*$/gm, '') + '\nreturn { pick: pick, fellBack: fellBack };'); }
catch (e) { ck('the server blocks are plain JavaScript that runs', false, e.message); }
const C = (id, name, kw) => ({ rec_id: id, name, kw_sim: kw, vec_sim: 0.1, search_doc: name });
const lib = [C('r1', 'Masseria Moroseta', 0.31), C('r2', 'Arte', 0.2), C('r3', 'Hakosem Falafel', 0.25), C('r4', 'The Israel Museum', 0.5), C('r5', 'Mitzpe Ramon Inn', 0.2)];
const ids = (r) => r ? r.pick.map((p) => p.c.rec_id).join(',') : 'did not run';
if (run) {
  let r = run([], lib, 12, 'mas', norm);
  ck('"mas", when the AI step says nothing fits, still finds Masseria Moroseta', ids(r) === 'r1', ids(r));
  r = run([], lib, 12, 'hako fal', norm);
  ck('"hako fal" finds Hakosem Falafel (every typed word starts a word of the name)', ids(r) === 'r3', ids(r));
  r = run([], lib, 12, 'mitzpe', norm);
  ck('a whole word still works: "mitzpe"', ids(r) === 'r5', ids(r));
  r = run([], lib, 12, 'a', norm);
  ck('...but one letter does not open the net to everything', ids(r) === '', ids(r));
  r = run([], lib, 12, 'gre', norm);
  ck('...and a start that begins no word of any name finds nothing (the "greta" rule holds)', ids(r) === '', ids(r));
  r = run([], lib, 12, 'mas ramon', norm);
  ck('...and every typed word must match, not just one', ids(r) === '', ids(r));
  r = run(null, lib.concat([C('r6', 'Arte Gallery', 1.0)]), 12, 'arte', norm);
  ck('when the AI step FAILS, only what literally matches comes back - not the top of the library', ids(r) === 'r6', ids(r));
  r = run([{ i: 3, why: 'a museum' }], lib, 12, 'museum', norm);
  ck('when the AI step answers, its answer stands (the net does not run)', ids(r) === 'r4' && r.fellBack === false, ids(r));
}

// ── 2 · the app, typing into Saved's search ─────────────────────────────────
let playwright = null;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) {}
(async () => {
  if (!playwright) { console.log('\n  (no Playwright: section 2 skipped)'); return finish(); }
  console.log('\n── 2 · the app: type into Saved, the server answering three ways ──\n');
  const version = (fs.readFileSync(appFile, 'utf8').match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  const typeIn = async (answer, text) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.route('https://trustnetsocial.com/**', (r) => {
      const p = new URL(r.request().url()).pathname;
      if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
      return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(p === '/' || p === '/index.html' ? appFile : path.join(REPO, 'web', p)) });
    });
    let asked = 0;
    await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', (route) => {
      const req = route.request(), p = new URL(req.url()).pathname;
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      if (p === '/functions/v1/search-library') { asked++; return json(answer); }
      if (p === '/auth/v1/user') return json({}, 401);
      return json(p.indexOf('/rest/v1/') === 0 && p.indexOf('/rpc/') < 0 ? [] : {});
    });
    const page = await ctx.newPage();
    await page.goto('https://trustnetsocial.com/');
    await page.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !ls || getComputedStyle(ls).display === 'none' || ls.style.opacity === '0'; }, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      var now = Date.now(), iso = function (t) { return new Date(t).toISOString(); };
      CURRENT_UID = 'u0'; AppState.isDemoMode = false;
      AppState.userProfile = { id: 'u0', name: 'Dan', avatar: 'D', avatarColor: 'var(--circle-1)', bio: '', location: '', shareByDefault: true, email: 'd@example.com', joinedDate: iso(now) };
      AppState._feedFetched = AppState._notifFetched = AppState._notifSeeded = AppState._answeredFetched = AppState._tmFetched = true;
      AppState._tmData = []; AppState._answered = []; AppState._feed = []; AppState.people = []; AppState.circleInterests = []; AppState.suggestions = []; AppState._notifications = [];
      AppState.userCircles = [{ id: 'c1', ownerId: 'u0', name: 'Travel', domain: 'travel', description: '', color: 'var(--circle-7)', location: '', isOwn: true, createdAt: iso(now), memberIds: [] }];
      AppState.userMembers = []; AppState.userQueries = []; AppState.userCollections = [];
      var can = function (id, name, kind, loc) { return { id: id, type: 'place', name: name, category: '', kind: kind, location: loc, description: '', imageEmoji: '', primaryCategory: 'travel', aiTags: [], imageUrl: '', hasSearchDoc: true }; };
      AppState.userCanonicals = [can('k1', 'Masseria Moroseta', 'hotel', 'Ostuni'), can('k2', 'Arte', 'restaurant', 'Lecce'), can('k3', 'Borgo Egnazia', 'hotel', 'Savelletri'), can('k4', 'Demon Copperhead', 'book', '')];
      AppState.userRecs = ['k1', 'k2', 'k3', 'k4'].map(function (k, i) { return { id: 'r' + (i + 1), canonicalId: k, circleId: 'c1', recommendedBy: null, note: '', rating: 0, tags: [], status: 'saved', date: iso(now - i * 864e5), addedAt: iso(now - i * 864e5), category: '' }; });
      document.getElementById('login').style.display = 'none'; document.getElementById('onboarding').style.display = 'none'; document.getElementById('app').style.display = 'flex';
      showView('library');
    });
    await page.waitForTimeout(300);
    await page.locator('#lib-search').click();
    await page.keyboard.type(text, { delay: 40 });
    await page.waitForTimeout(1500);   // past the 600ms wait and the answer
    const shown = await page.evaluate(() => [].map.call(document.querySelectorAll('#lib-results [class*="name"]'), (e) => e.innerText.trim()).filter(Boolean));
    await ctx.close();
    return { shown, asked };
  };
  try {
    let r = await typeIn({ ids: [], items: [], reranked: true }, 'mas');
    ck('[precondition] the app asked the server', r.asked > 0, r.asked);
    ck('"mas", the server saying nothing fits: Masseria Moroseta is still there', r.shown.indexOf('Masseria Moroseta') > -1, JSON.stringify(r.shown));
    r = await typeIn({ ids: ['r1', 'r2', 'r3', 'r4'], items: [], reranked: false, rerank_error: 'openai_500' }, 'arte');
    ck('"arte", the AI step failing and the server sending everything: only Arte shows', JSON.stringify(r.shown) === '["Arte"]', JSON.stringify(r.shown));
    r = await typeIn({ ids: ['r3', 'r1'], items: [{ rec_id: 'r3', why: 'a hotel' }, { rec_id: 'r1', why: 'a hotel' }], reranked: true }, 'hotel');
    ck('"hotel", answered by meaning: both hotels show, though neither name says hotel', r.shown.indexOf('Borgo Egnazia') > -1 && r.shown.indexOf('Masseria Moroseta') > -1 && r.shown.length === 2, JSON.stringify(r.shown));
    r = await typeIn({ ids: [], items: [], reranked: true }, 'ski');
    ck('...and a search nothing answers still says so (nothing is invented)', r.shown.length === 0, JSON.stringify(r.shown));
  } catch (e) { ck('section 2 finished', false, e.message); }
  await browser.close();
  finish();
})();
function finish() {
  console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
  if (OLD) console.log(fail > 0 ? '  CONTROL OK — before v0.104.4 a half-typed name vanished.\n' : '  CONTROL BROKEN — the baseline PASSES.\n');
  process.exit(fail ? 1 : 0);
}
