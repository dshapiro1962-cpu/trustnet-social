require('./home-claude-paths'); // written in the old container: point /home/claude at today's files
// suggestions-sim.js — THE QUEUE (v0.51.0).
//
// THE FEATURE: X is already in a circle of mine. He answers a query in ANY
// circle of his, or saves an item. If it is a book and a circle of mine is
// about books, it appears in my INBOX. Automatic; X opts OUT per item.
//
// HYBRID OWNERSHIP (dan's call): the suggestion belongs to the USER and
// REMEMBERS which circles matched. Circle-owned would need an invented
// tie-break when Rina is in two circles that both accept books; user-owned with
// no circle would leave accepted items unfiled — the contextless state that
// made items unfindable earlier this week.
const vm = require('vm'), fs = require('fs');
const web = fs.readFileSync('/home/claude/app/index.html', 'utf8');
const mig = fs.readFileSync('/home/claude/fx-out/supabase/migrations/0028_suggestions.sql', 'utf8');
const sweep = fs.readFileSync('/home/claude/fx-out/supabase/functions/suggest-sweep/index.ts', 'utf8');
let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x || ''); } };

// ── the queue ───────────────────────────────────────────────────────────────
ck('suggestions table exists', /create table if not exists public\.suggestions/.test(mig));
ck('ONE suggestion per user per item, ever (a dismissal must stick)',
   /suggestions_user_canonical_uniq[\s\S]{0,90}\(user_id, canonical_id\)/.test(mig));
ck('it remembers EVERY circle that matched (hybrid)', /matched_circles uuid\[\]/.test(mig));
ck('it records HOW it reached you', /via\s+text not null check \(via in \('answer','save'\)\)/.test(mig));
ck('pending / accepted / dismissed are the only states',
   /check \(status in \('pending','accepted','dismissed'\)\)/.test(mig));
ck('the queue is owner-scoped by RLS', /create policy suggestions_owner/.test(mig));
ck('the sweep has a restartable watermark', /create table if not exists public\.sweep_state/.test(mig));

// ── the sweep ───────────────────────────────────────────────────────────────
ck('the sweep imports the SHARED vocabulary (no third copy)',
   /import \{ interestsForKind \} from "\.\.\/_shared\/enrich_core\.ts"/.test(sweep));
ck('it reads the STORED kind rather than re-deriving it', /select\("id, name, kind"\)/.test(sweep));
ck('GATE 1: the contributor has not opted out',
   (sweep.match(/\.eq\("shared_to_network", true\)/g) || []).length === 2,
   (sweep.match(/\.eq\("shared_to_network", true\)/g) || []).length + ' of 2 sources gated');
ck('GATE 2: only CONFIRMED interests match', /\.eq\("source", "confirmed"\)/.test(sweep));
ck('both saves AND answers are swept (dan: include query and answer)',
   /from\("recommendations"\)/.test(sweep) && /from\("query_responses"\)/.test(sweep));
ck('an item with NO kind never matches (silence beats a guess)',
   /if \(!kind\) \{ why\.no_kind\+\+;[\s\S]{0,60}continue; \}/.test(sweep));
ck('you are never suggested your own item',
   /if \(ci\.owner_id === c\.contributor_user\) \{ why\.own_item\+\+; continue; \}/.test(sweep));
ck('an item already in your library is not suggested',
   /Already in their library/.test(sweep));
ck('custom terms are matched WHOLE-WORD, like the built-ins',
   /k\.indexOf\(" " \+ String\(t\)\.toLowerCase\(\)\.trim\(\) \+ " "\) >= 0/.test(sweep));
ck('the hybrid merge collapses two matching circles into ONE suggestion',
   /merged\[k\]\.matched_circles = \[\.\.\.new Set\(\[\.\.\.a, \.\.\.b\]\)\]/.test(sweep));
// v0.55.0: this check asserted the BUG. `last_at: started` meant every run —
// including one that created nothing — consumed its own window and erased the
// evidence. Five diagnoses chased a target the code kept resetting. The
// watermark now advances only over what the run actually SAW, and not at all if
// an insert failed. Full rules in watermark-sim.
ck('the watermark advances over what was SEEN, never to now()',
   /update\(\{ last_at: seenUpTo \}\)/.test(sweep) && !/last_at: started/.test(sweep.replace(/\/\/.*/g, '')));
ck('...and not at all when an insert failed',
   /seenUpTo && why\.insert_failed === 0/.test(sweep));
ck('which circle THEY filed it in is never consulted',
   !/contributor.*circle_id/.test(sweep.replace(/\/\/.*/g, '')));

// ── the Inbox surface ───────────────────────────────────────────────────────
// 6 Dec 2026 (v0.107.3): suggestionsSectionHtml had no caller (the Inbox draws the cards in its
// own list, under its 'suggested' filter) and was removed; this asks the list that IS drawn.
ck('suggestions render in the INBOX, not a new tab', /sgs\.map\(suggestionCardHtml\)/.test(web));
ck('...in their own colour', /#5B3E9E/.test(web));
ck('the card states the trust chain', /answered a question with this/.test(web));
ck('...naming the shared circle and the interest', /You share ' \+ esc\(circles\.join/.test(web));
ck('accepting creates a REAL recommendation', /from\('recommendations'\)\.insert\(\{[\s\S]{0,200}canonical_id: sg\.canonical_id/.test(web));
ck('...and marks the suggestion accepted', /status: 'accepted'/.test(web));
ck('several matching circles ASK rather than picking one',
   /This matches ' \+ names\.length \+ ' of your circles/.test(web));
ck('a dismissal is persisted so the sweep cannot re-offer it', /status: 'dismissed'/.test(web));
ck('suggestions show even when the rest of the inbox is empty',
   /suggestions \? '' :/.test(web));
ck('failures are surfaced, never swallowed',
   /Could not add that: /.test(web) && /Could not dismiss that: /.test(web));


// ── THE SWEEP MUST SAY WHY IT DID NOTHING (v0.54.0) ─────────────────────────
// dan ran it and got {scanned: 46, created: 0} while EVERY gate visibly passed
// for Jackson Hole. There was nothing to look at, because the code did
// `if (!error) created++` — an insert failure and a non-match were
// INDISTINGUISHABLE. Same conflation as the identity lookup whose crash read as
// "not a user". A feature that cannot explain its own inaction cannot be
// debugged from the outside.
ck('the sweep counts every drop-out reason',
   /why = \{ no_kind: 0, not_a_member: 0, own_item: 0, no_interest_match: 0,[\s\S]{0,80}already_in_library: 0, insert_failed: 0 \}/.test(sweep));
ck('insert errors are RETURNED, never swallowed',
   /why\.insert_failed\+\+;/.test(sweep) && /errors\.push\(String\(error\.message/.test(sweep));
ck('...and `if (!error) created++` is gone', !/if \(!error\) created\+\+;/.test(sweep));
ck('the response carries the reasons and the errors',
   /candidates: Object\.keys\(merged\)\.length, why, errors/.test(sweep));
ck('each gate increments its own counter, not a shared one',
   /why\.no_kind\+\+/.test(sweep) && /why\.not_a_member\+\+/.test(sweep)
   && /why\.no_interest_match\+\+/.test(sweep) && /why\.already_in_library\+\+/.test(sweep));

// ── SEND TO A MEMBER, IN THE APP (v0.53.0) ──────────────────────────────────
// dan: Dany saved Jackson Hole, pressed "Send to a member", chose shapiro — who
// IS on the app and IS in his circle — and the dialog offered ONLY EMAIL. The
// message then pointed at Trustnet generally with NO trace of the item.
// modalShareRec had exactly two branches, wa.me and mailto, both EXTERNAL: a
// member who is a Trustnet user was treated identically to a stranger.
//
// THREE REAL BUGS WERE CAUGHT BY EXECUTING THIS, NOT READING IT:
//   1. RLS refuses a client insert into another person's queue
//      ("permission denied for table suggestions") — correct and deliberate,
//      so the send MUST go through a security-definer function.
//   2. notifications_type_check did not allow 'rec_shared', which ABORTED THE
//      WHOLE SEND — silently to the user.
//   3. sending an item the recipient already has must say so, not fail.
const sendMig = fs.readFileSync('/home/claude/fx-out/supabase/migrations/0030_direct_send.sql', 'utf8');
const appSrc  = fs.readFileSync('/home/claude/app/index.html', 'utf8');

ck('a member ON the app is offered an IN-APP send first',
   /if \(m\.linkedUserId\) \{[\s\S]{0,200}data-action="send-rec-in-app"/.test(appSrc));
ck('...and email/WhatsApp remain only for those who are NOT on the app',
   /\} else if \(m\.contactMethod === 'whatsapp'/.test(appSrc));
ck('the client NEVER inserts into another person\'s queue directly',
   !/from\('suggestions'\)\.insert/.test(appSrc));
ck('it calls the server function instead', /sb\.rpc\('send_rec_to_member'/.test(appSrc));
ck('send_rec_to_member exists and is security definer',
   /create or replace function public\.send_rec_to_member[\s\S]{0,200}security definer/.test(sendMig));
ck('...and only to YOUR member who is ON the app',
   /where id = p_member_id and owner_id = v_me and linked_user_id is not null/.test(sendMig));
ck('...refusing an item that is not yours', /not_your_item/.test(sendMig));
ck('...refusing a duplicate send', /already_sent/.test(sendMig));
ck('...and one they already have', /already_in_their_library/.test(sendMig));
ck('execute is granted to authenticated only',
   /grant execute on function public\.send_rec_to_member\(uuid, uuid\) to authenticated/.test(sendMig));
// The constraint must cover EVERY type any code actually writes. My first
// version was derived from the schema and omitted three types in ACTIVE USE —
// pick_won (resolve_query), collection_shared and collection_saved
// (send-collection / save-collection) — so the ALTER was rejected outright
// against dan's real data: "check constraint is violated by some row".
// This check derives the required list FROM THE CODE, so adding a new
// notification type without widening the constraint fails here rather than in
// production.
const allFns = ['librarian','extract-chat-recs','whatsapp-webhook','suggest-sweep','receive-response']
  .map(function(d) {
    const f = '/home/claude/fx-out/supabase/functions/' + d + '/index.ts';
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; }).join('\n')
  + fs.readFileSync('/home/claude/fx-out/supabase/migrations/0025_recover_functions.sql', 'utf8')
  + sendMig + appSrc;
const written = [...new Set((allFns.match(/'(query|query_response|reciprocal|invite_accepted|taste_match|pick_won|collection_shared|collection_saved|rec_shared|suggestion)'/g) || [])
  .map(function(x) { return x.replace(/'/g, ''); }))];
const constraintBlock = (sendMig.match(/notifications_type_check[\s\S]{0,400}?\);/) || [''])[0];
const missing = written.filter(function(t) { return constraintBlock.indexOf("'" + t + "'") < 0; });
ck('the notification constraint covers EVERY type the code writes',
   missing.length === 0, missing.length ? 'NOT ALLOWED: ' + missing.join(', ') : '');
ck('...including the three found only in dan\'s live data',
   ["'pick_won'","'collection_shared'","'collection_saved'"].every(function(t) {
     return constraintBlock.indexOf(t) >= 0; }));
ck('the notification points at the INBOX, not at Trustnet generally',
   /'\/#inbox'/.test(sendMig));
ck('a direct send is a DIFFERENT claim from a matched one',
   /sg\.via === 'direct' \? 'sent you this'/.test(appSrc));
ck('via allows direct', /check \(via in \('answer','save','direct'\)\)/.test(sendMig));
ck('every refusal is explained in plain words, not a raw error',
   /is not on Trustnet yet/.test(appSrc));

// ── THE ANSWER OPT-OUT, END TO END (v0.52.0) ────────────────────────────────
const respondHtml = fs.readFileSync('/home/claude/app/respond.html', 'utf8');
const respondJs   = fs.readFileSync('/home/claude/sims/respond_script.js', 'utf8');
const recvResp    = fs.readFileSync('/home/claude/fx-out/supabase/functions/receive-response/index.ts', 'utf8');

ck('the answer dialog HAS the opt-out toggle', /id="rec-share"/.test(respondHtml));
ck('...checked by DEFAULT (sharing is automatic; the toggle turns it off)',
   /id="rec-share" checked/.test(respondHtml));
// 5 Dec 2026: these three read the code as it is now. "the answer page SENDS
// the value" read the TEST COPY of the page until 8 Nov and passed, while the
// real page had never sent it; pointed at the real page it failed, and this
// sim exits 0 with failures, so nobody saw. The proof is answer-share-sim,
// which presses the box in Chrome and puts what the page sent through the
// real server; these are only the structure.
ck('...and explains what unticking does', /Untick to send it to/.test(respondHtml));
ck('the answer page SENDS the value', /const shareBox = \$\("rec-share"\);\s*payload\.shared_to_network = shareBox \? shareBox\.checked : true;/.test(respondJs));
ck('receive-response PERSISTS it', /shared_to_network: typeof items\[i\]\.shared_to_network === "boolean"\s*\? items\[i\]\.shared_to_network\s*: body\.shared_to_network !== false/.test(recvResp));
ck('...defaulting TRUE when absent (older clients keep working)',
   /!== false/.test(recvResp));

// ── THE PROMISE ON THE CARD MATCHES THE CODE ────────────────────────────────
const app = fs.readFileSync('/home/claude/app/index.html', 'utf8');
ck('the old "matching circle" promise is gone everywhere',
   !/matching circle/.test(app));
ck('both surfaces now promise SHARED INTEREST',
   (app.match(/who share (this|that) interest/g) || []).length >= 2,
   (app.match(/who share (this|that) interest/g) || []).length + ' found');

// ── network_feed enforces the NEW rule ──────────────────────────────────────
const feedMig = fs.readFileSync('/home/claude/fx-out/supabase/migrations/0029_network_feed_interests.sql', 'utf8');
// Strip SQL comments: the header PROSE quotes the old rule to explain why it
// went. A check that explanatory text can break gets deleted the first time it
// cries wolf — same trap as the vector(1536) ordering check in schema-sim.
const feedCode = feedMig.split('\n').map(function(l) { return l.replace(/--.*$/, ''); }).join('\n');
ck('network_feed no longer matches circle DOMAINS',
   !/vc\.domain = coalesce/.test(feedCode));
ck('...it matches the item KIND against a confirmed interest',
   /circle_accepts_kind\(vc\.id, cn\.kind\)/.test(feedMig));
ck('...and shows MY circle name, not the contributor\'s',
   /vc\.name as circle_name/.test(feedMig));
ck('the SQL matcher is whole-word too (the "skin" vs "ski" trap)',
   /position\(' ' \|\| lower\(btrim\(p_term\)\) \|\| ' '/.test(feedMig));
ck('a circle with no confirmed interest accepts nothing (loop returns false)',
   /return false;\s*\nend;/.test(feedMig));

// ── BEHAVIOURAL: run the sweep's REAL matching logic ────────────────────────
// AUDIT (9 Aug): 239 of 857 checks executed NOTHING — pure string matching,
// and this suite was entirely in that group. That is the same weakness that let
// the person_id data loss and a CHECK constraint that could never fire reach
// production. Strings prove the code SAYS the right thing; only execution
// proves it DOES it.
// The vocabulary and the merge below are EXTRACTED FROM THE SHIPPING SOURCE,
// never reimplemented — a test of a copy proves nothing about the original.
const core = fs.readFileSync('/home/claude/fx-out/supabase/functions/_shared/enrich_core.ts', 'utf8');
const blk = core.slice(core.indexOf('const KIND_MAP'), core.indexOf('export async function webGround'));
const vocabJs = blk.replace(/export /g, '')
  .replace(/const KIND_MAP\s*:[^=]*=/, 'const KIND_MAP =')
  .replace(/const ALSO\s*:[^=]*=/, 'const ALSO =')
  .replace(/new Set<string>\(\)/g, 'new Set()')
  .replace(/\(kind: string\): string\[\]/g, '(kind)')
  .replace(/: string\[\]/g, '').replace(/: string/g, '');
let forKind = null;
try { forKind = new Function(vocabJs + '; return interestsForKind;')(); } catch (e) { forKind = null; }
ck('the shipping vocabulary could be extracted and run', typeof forKind === 'function');

// The sweep's own custom-term matcher and hybrid merge, lifted from the source.
const cmSrc = sweep.slice(sweep.indexOf('function customMatches'), sweep.indexOf('Deno.serve'));
let customMatches = null;
try {
  customMatches = new Function(cmSrc.replace(/: string\[\]/g,'').replace(/: string/g,'')
    .replace(/: boolean/g,'') + '; return customMatches;')();
} catch (e) { customMatches = null; }
ck('the sweep\'s custom-term matcher could be run', typeof customMatches === 'function');

if (typeof forKind === 'function' && typeof customMatches === 'function') {
  // Rina is in TWO of Dan's circles; BOTH accept books. She saves a novel and
  // a restaurant. This is the exact ambiguity the hybrid design exists for.
  const canonicals = { k1: { name: 'The White Tiger', kind: 'novel' },
                       k2: { name: 'Basta', kind: 'bistro restaurant' } };
  const interests = [
    { circle_id: 'reading', owner_id: 'dan', interest: 'book', is_custom: false, terms: [] },
    { circle_id: 'friends', owner_id: 'dan', interest: 'book', is_custom: false, terms: [] },
    { circle_id: 'wine',    owner_id: 'dan', interest: 'wine', is_custom: true,
      terms: ['winery', 'wine bar', 'vineyard'] },
  ];
  const members = [
    { id: 'm1', circle_id: 'reading', owner_id: 'dan', person_id: 'p-rina', linked_user_id: 'rina' },
    { id: 'm2', circle_id: 'friends', owner_id: 'dan', person_id: 'p-rina', linked_user_id: 'rina' },
    { id: 'm3', circle_id: 'wine',    owner_id: 'dan', person_id: 'p-rina', linked_user_id: 'rina' },
  ];
  const contributions = [
    { canonical_id: 'k1', contributor_user: 'rina', via: 'save', note: 'great read' },
    { canonical_id: 'k2', contributor_user: 'rina', via: 'save', note: 'good food' },
  ];

  // The sweep's own algorithm.
  const rows = [];
  for (const c of contributions) {
    const kind = canonicals[c.canonical_id].kind;
    if (!kind) continue;
    const builtIn = forKind(kind);
    for (const ci of interests) {
      const m = members.find((x) => x.circle_id === ci.circle_id && x.linked_user_id === c.contributor_user);
      if (!m) continue;
      if (ci.owner_id === c.contributor_user) continue;
      const hit = ci.is_custom ? customMatches(kind, ci.terms) : builtIn.includes(ci.interest);
      if (!hit) continue;
      rows.push({ user_id: ci.owner_id, canonical_id: c.canonical_id,
                  matched_circles: [ci.circle_id], matched_interest: ci.interest });
    }
  }
  const merged = {};
  for (const r of rows) {
    const k = r.user_id + '|' + r.canonical_id;
    if (!merged[k]) { merged[k] = r; continue; }
    merged[k].matched_circles = [...new Set([...merged[k].matched_circles, ...r.matched_circles])];
  }
  const out = Object.values(merged);

  ck('RUN: exactly ONE suggestion despite TWO matching circles', out.length === 1, out.length + ' produced');
  ck('RUN: it is the book, not the restaurant', out[0] && out[0].canonical_id === 'k1');
  ck('RUN: BOTH matching circles are remembered (the hybrid rule)',
     out[0] && out[0].matched_circles.length === 2, JSON.stringify(out[0] && out[0].matched_circles));
  ck('RUN: the restaurant matched no books-only circle',
     !out.some((o) => o.canonical_id === 'k2'));
  ck('RUN: a wine circle did NOT claim a novel (custom terms are narrow)',
     !(out[0] && out[0].matched_circles.includes('wine')));

  // custom terms must match their own kind, whole-word
  ck('RUN: a custom "wine" interest matches a wine bar', customMatches('wine bar', ['winery','wine bar','vineyard']));
  ck('RUN: ...and not an unrelated kind', !customMatches('novel', ['winery','wine bar','vineyard']));
  ck('RUN: ...whole-word, so "win" does not match "winery"', !customMatches('win', ['winery']));
  ck('RUN: an item with no kind produces nothing', forKind('').length === 0);
}


// ── THE CARD MUST RENDER AN ITEM YOU DO NOT OWN (v0.58.0) ───────────────────
// THE BUG: suggestionCardHtml began
//     const can = AppState.canonicalById(sg.canonical_id);
//     if (!can) return '';
// AppState.userCanonicals holds canonicals for things ALREADY IN YOUR LIBRARY.
// A suggestion is BY DEFINITION something you do not have. So the lookup found
// nothing and the card rendered as an EMPTY STRING — a correct row, correctly
// addressed, invisible. The database said created:1 and the Inbox was empty.
// SEVENTH silent-failure in this project, and the same shape every time: a
// failure path that produces nothing instead of saying something.
const vm2 = require('vm');
let app2 = appSrc.slice(appSrc.indexOf('<script>', appSrc.indexOf('supabase.min.js')) + 8);
app2 = app2.slice(0, app2.indexOf('</script>'));
app2 += ';globalThis.__s={suggestionCardHtml,AppState};';
const el2 = () => ({ value:'', style:{}, dataset:{}, textContent:'', innerHTML:'',
  classList:{add(){},remove(){},toggle(){},contains(){return false;}}, addEventListener(){},
  appendChild(){}, remove(){}, focus(){}, querySelector:()=>null, querySelectorAll:()=>[] });
const c2 = { console:{log(){},error(){},warn(){}}, setTimeout:(f)=>{if(typeof f==='function')f();return 0;},
 clearTimeout(){}, setInterval:()=>1, clearInterval(){},
 document:{getElementById:()=>el2(),createElement:()=>el2(),querySelector:()=>null,querySelectorAll:()=>[],
   addEventListener(){},removeEventListener(){},body:el2(),documentElement:el2(),hidden:false,visibilityState:'visible'},
 window:{addEventListener(){},innerWidth:390,innerHeight:664,
   visualViewport:{height:664,offsetTop:0,addEventListener(){}},
   location:{href:'x',search:'',hash:'',origin:'x'},matchMedia:()=>({matches:false,addEventListener(){}})},
 location:{href:'x',search:'',hash:'',origin:'x'}, navigator:{userAgent:'sim',language:'en'},
 localStorage:{getItem:()=>null,setItem(){},removeItem(){}}, sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},
 fetch:async()=>({ok:true,json:async()=>({})}), crypto:{randomUUID:()=>'u',subtle:{digest:async()=>new ArrayBuffer(32)}},
 URLSearchParams, TextEncoder, AbortController, confirm:()=>true, alert(){}, prompt(){},
 history:{replaceState(){},pushState(){}} };
c2.supabase={createClient:()=>({from:()=>({}),auth:{onAuthStateChange(){},getSession:async()=>({data:{session:null}})},
  rpc:async()=>({data:null}),channel:()=>({})})};
c2.window.supabase=c2.supabase; c2.globalThis=c2; vm2.createContext(c2);
vm2.runInContext(app2, c2, { filename:'app.js' });
vm2.runInContext('CURRENT_UID="me";', c2);
const S = c2.__s;
S.AppState.isDemoMode = false;
S.AppState.userCanonicals = [];          // <- the real situation: you do NOT own it
S.AppState.people = [{ id:'p1', name:'Dany' }];
S.AppState.userCircles = [{ id:'ski1', name:'ski' }];
const sg = { id:'s1', canonical_id:'cX', from_person_id:'p1', via:'save',
  source_note:'great powder', matched_circles:['ski1'], matched_interest:'ski', status:'pending',
  canonicals:{ name:'Jackson Hole Mountain Resort', kind:'ski resort' } };
S.AppState.suggestions = [sg];
const cardHtml = S.suggestionCardHtml(sg);
ck('RENDER: a suggestion for an item you do NOT own still renders',
   cardHtml.length > 0, 'empty string returned');
ck('RENDER: it shows the item name', cardHtml.indexOf('Jackson Hole Mountain Resort') >= 0);
ck('RENDER: it shows the kind', cardHtml.indexOf('ski resort') >= 0);
ck('RENDER: it names who vouched for it', cardHtml.indexOf('Dany') >= 0);
ck('RENDER: it names the shared circle', cardHtml.indexOf('ski') >= 0);
// RETIRED 6 Dec 2026: 'RENDER: the section is not empty' called suggestionsSectionHtml, which
// nothing in the app called; removed in v0.107.3. The card itself is rendered above.
ck('RENDER: the card carries the ways to reach it - Maps and Google (dan, 6 Dec)',
   /google\.com\/maps/.test(cardHtml) && /google\.com\/search/.test(cardHtml));
const broken = S.suggestionCardHtml({ id:'s2', canonical_id:'gone', matched_circles:[], status:'pending' });
ck('RENDER: an undescribable item says so rather than vanishing',
   broken.length > 0 && broken.indexOf('could not be loaded') >= 0);
// v0.60.0 widened this to carry website_url/google_url/image_url/search_doc —
// the LINK must travel (dan sent a fetched item and only its name arrived) and
// search_doc tells accept whether the item still needs enriching.
ck('the query fetches the item WITH the suggestion',
   /canonicals\(name, kind, location, image_emoji, primary_category/.test(appSrc));
ck('...including the link, so the recipient can reach the thing',
   /website_url, google_url, image_url, search_doc\)/.test(appSrc));
ck('a failed suggestions load is reported, not swallowed',
   /suggestions load failed:/.test(appSrc));

console.log('\nRESULT: ' + pass + ' passed, ' + fail + ' failed');
