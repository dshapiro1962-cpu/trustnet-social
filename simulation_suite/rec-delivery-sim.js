// rec-delivery-sim.js - a recommendation to a friend NOT on Trustnet is delivered by Trustnet (v0.107.2).
//
// dan, 6 Dec 2026: "when i send a recommendation to a member of a circle who is
// not on the app he should get it whether by mail or WhatsApp depending how i
// registerd him in the circle and of course he should get an invite". He had
// added Test3 by email to his dining circle and pressed Send four times: the
// app made four invitation links and sent nothing. It could only draw a button
// that opened the SENDER's own mail app, and on Recommend that button was drawn
// below the button held at the foot of an iPhone screen - out of sight.
//
// RUNS THE REAL FILES:
//   1  supabase/functions/send-rec/index.ts WITH the real senders of
//      _shared/channels.ts (types stripped by Node 24), in a vm whose fetch
//      records Resend and Meta instead of calling them, and whose database
//      answers as the real one does for the caller: RLS (own rows only;
//      canonicals readable by anyone signed in) and create_personal_invite's
//      rules from 0059
//   2  web/index.html in Chrome at iPhone size (390 x 664, Safari's bars
//      showing), signed in through the real boot, on Recommend and on Send
//      from Saved, against a stub that answers send-rec
//
//   node simulation_suite/rec-delivery-sim.js               the files as they are
//   node simulation_suite/rec-delivery-sim.js --old         pre-v0.107.2/ and no send-rec - MUST FAIL
//   node simulation_suite/rec-delivery-sim.js --sabotage=N  N = 1..7 - MUST FAIL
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
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 320))); } };
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const FN = path.join(REPO, 'supabase', 'functions', 'send-rec', 'index.ts');
const files = {
  app: read(OLD ? path.join(__dirname, 'pre-v0.107.2', 'index.html') : path.join(REPO, 'web', 'index.html')),
  fn: OLD ? null : (fs.existsSync(FN) ? read(FN) : null),
  chan: read(path.join(REPO, 'supabase', 'functions', '_shared', 'channels.ts')),
  links: fs.existsSync(path.join(REPO, 'supabase', 'functions', '_shared', 'item_links.ts')) ? read(path.join(REPO, 'supabase', 'functions', '_shared', 'item_links.ts')) : null,
  enrich: read(path.join(REPO, 'supabase', 'functions', '_shared', 'enrich_core.ts')),
};
// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ['fn', 'recEmailHtml({ sender, name, location, note, link, inviteUrl })', 'recEmailHtml({ sender, name, location, note, link, inviteUrl: "" })'],
  2: ['fn', '    if (m.linked_user_id) { results.push({ member_id: id, channel, ok: false, error: "on_trustnet" }); continue; }\n', ''],
  3: ['fn', 'const template = Deno.env.get("WA_REC_TEMPLATE") || "";', 'const template = Deno.env.get("WA_REC_TEMPLATE") || "trustnet_query_v1";'],
  4: ['app', '  if (byServer.length) {', '  if (false) {'],
  5: ['app', "((s && s.invite_url) || await personalInviteLink(m.id, newInviteToken()))", "(await personalInviteLink(m.id, newInviteToken()))"],
  6: ['app', '      sent.push({ id: m.id, name: m.name, via: s.channel });\n', ''],
  7: ['app', "    + '<div id=\"q-result\" style=\"font-size:13px;color:var(--muted);line-height:1.6;\"></div>'\n    + '<button class=\"btn btn-primary\" id=\"q-send\" data-action=\"q-send\">Send</button>'",
          "    + '<button class=\"btn btn-primary\" id=\"q-send\" data-action=\"q-send\">Send</button>'\n    + '<div id=\"q-result\" style=\"font-size:13px;color:var(--muted);line-height:1.6;\"></div>'"],
  // No sabotage for the scroll on Send from Saved: measured 6 Dec, that sheet
  // grows upward and keeps its foot on screen by itself (sixteen people, Yael's
  // tap-to-send line: the result ends at 652 of 664 with or without it). It is
  // a belt there; scenario D checks the outcome, the result and her button on screen.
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
console.log('rec-delivery-sim - ' + (OLD ? 'BASELINE pre-v0.107.2, no send-rec (must fail)' : 'web/index.html + send-rec') + ' - ' + version);

// ── 1. the real send-rec ────────────────────────────────────────────────────
const DAN = 'u-dan', OTHER = 'u-other';
function db() {
  return {
    users: [{ id: DAN, name: 'dan shapiro' }, { id: OTHER, name: 'Someone Else' }],
    recommendations: [{ id: 'r1', owner_id: DAN, note: 'Ask for the window table.', canonical_id: 'k1' }, { id: 'r-other', owner_id: OTHER, note: '', canonical_id: 'k1' }],
    canonicals: [{ id: 'k1', name: 'Cafe Italya', location: 'Jerusalem', google_place_id: 'ChIJcafeItalya0001' }],
    members: [
      { id: 'm-test3', owner_id: DAN, name: 'Test3', contact_method: 'email', contact_value: 'test3@example.com', linked_user_id: null, is_external_source: false },
      { id: 'm-yael', owner_id: DAN, name: 'Yael', contact_method: 'whatsapp', contact_value: '+972501112233', linked_user_id: null, is_external_source: false },
      { id: 'm-tal', owner_id: DAN, name: 'Tal', contact_method: 'email', contact_value: 'tal@example.com', linked_user_id: 'u-tal', is_external_source: false },
      { id: 'm-theirs', owner_id: OTHER, name: 'Not dan’s', contact_method: 'email', contact_value: 'theirs@example.com', linked_user_id: null, is_external_source: false },
    ],
  };
}
// The database as the caller sees it: RLS (own rows; canonicals for anyone signed
// in), and create_personal_invite as 0059 wrote it.
function caller(data, uid, rec, opts) {
  const visible = (t, r) => (t === 'canonicals' ? true : t === 'users' ? r.id === uid : r.owner_id === uid);
  const from = (table) => {
    const fl = [];
    const rows = () => (data[table] || []).filter((r) => visible(table, r)).filter((r) => fl.every((f) => f(r)));
    const api = {
      select() { return api; },
      eq(c, v) { fl.push((r) => r[c] === v); return api; },
      in(c, vs) { fl.push((r) => vs.indexOf(r[c]) > -1); return api; },
      single() { const x = rows(); return Promise.resolve(x.length === 1 ? { data: x[0], error: null } : { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned' } }); },
      then(ok, no) { return Promise.resolve({ data: rows(), error: null }).then(ok, no); },
    };
    return api;
  };
  const rpc = async (name, a) => {
    rec.rpc.push({ name, a });
    if (name !== 'create_personal_invite') return { data: null, error: { message: 'no such function' } };
    if (opts.refuseInvite) return { data: null, error: { message: 'refused for the test' } };
    if (!/^[0-9a-f]{32}$/.test(String(a.p_token || ''))) return { data: null, error: null };
    const m = data.members.find((x) => x.id === a.p_member_id && x.owner_id === uid && !x.is_external_source);
    if (!m) return { data: null, error: null };
    rec.invites.push({ member: m.id, token: a.p_token });
    return { data: a.p_token, error: null };
  };
  return { from, rpc };
}
async function runFn(user, body, opts) {
  opts = opts || {};
  const data = db(), rec = { rpc: [], invites: [], fetch: [] };
  let handler = null;
  const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { 'content-type': 'application/json' } });
  const env = { RESEND_API_KEY: 'RESEND-KEY', RESEND_FROM_EMAIL: 'Trustnet <hello@example.com>', WHATSAPP_PHONE_ID: 'PHONE-ID', WHATSAPP_TOKEN: 'WA-TOKEN' };
  if (opts.template) env.WA_REC_TEMPLATE = opts.template;
  const ctx = { console: { log() {}, error() {} }, Request, Response, URL, JSON, String, Number, Math, Array, Object, Promise, encodeURIComponent, Uint8Array,
    crypto: crypto.webcrypto,
    Deno: { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } },
    fetch: async (u, init) => {
      let b = {}; try { b = JSON.parse((init && init.body) || '{}'); } catch (e) {}
      rec.fetch.push({ url: String(u), body: b });
      if (/api\.resend\.com/.test(String(u)) && opts.resendFails) return new Response('{"message":"The from address is not verified"}', { status: 403 });
      return new Response('{"id":"x"}', { status: 200 });
    },
    getUserId: async (req) => req.headers.get('x-test-user') || null,
    userClient: (req) => caller(data, req.headers.get('x-test-user'), rec, opts),
    json, err: (m, s) => json({ error: m }, s || 400), handleOptions: () => null };
  const strip = (src) => stripTypeScriptTypes(src.replace(/^import [^\n]*\n/gm, '').replace(/^export /gm, ''));
  // send-rec draws its links with the shared rule since v0.107.3 (item-links-sim),
  // loaded in a scope of its own so enrich_core's names stay out of send-rec's.
  const libs = (files.links && !OLD) ? '(function(){' + strip(files.enrich) + '\n' + strip(files.links) + '\nthis.itemLinks = itemLinks; this.ITEM_LINK_FIELDS = ITEM_LINK_FIELDS;}).call(this);\n' : '';
  vm.runInNewContext(libs + strip(files.chan) + '\n' + strip(files.fn), ctx, { filename: 'send-rec/index.ts' });
  const headers = { 'content-type': 'application/json' };
  if (user) headers['x-test-user'] = user;
  const r = await handler(new Request('https://x/functions/v1/send-rec', { method: 'POST', headers, body: JSON.stringify(body) }));
  const text = await r.text();
  let out = {}; try { out = JSON.parse(text); } catch (e) {}
  const res = (id) => ((out.results || []).find((x) => x.member_id === id) || {});
  return { status: r.status, out, res, rec, mails: rec.fetch.filter((f) => /api\.resend\.com/.test(f.url)), was: rec.fetch.filter((f) => /graph\.facebook\.com/.test(f.url)) };
}
async function section1() {
  console.log('1  send-rec (the real server file, with the real senders)');
  if (!files.fn) { ck('send-rec exists and Trustnet sends the recommendation itself', false, 'no supabase/functions/send-rec/index.ts'); return; }
  let r = await runFn(null, { rec_id: 'r1', member_ids: ['m-test3'] });
  ck('signed out: refused, and nothing is sent', r.status === 401 && r.mails.length === 0, 'status ' + r.status);

  r = await runFn(DAN, { rec_id: 'r1', member_ids: ['m-test3'] });
  const m = r.mails[0] || { body: {} }, inv = r.rec.invites.find((x) => x.member === 'm-test3');
  ck('Test3, added by email, is sent ONE email by Trustnet, to his address', r.mails.length === 1 && m.body.to === 'test3@example.com' && r.res('m-test3').ok === true && r.res('m-test3').channel === 'email', JSON.stringify(r.out));
  ck('...from the Trustnet sender, saying who recommends what', m.body.from === 'Trustnet <hello@example.com>' && m.body.subject === 'dan shapiro recommends Cafe Italya', m.body.subject);
  const h = String(m.body.html || '');
  ck('...the item, where it is and the note', /Cafe Italya/.test(h) && /Jerusalem/.test(h) && /Ask for the window table\./.test(h), h.slice(0, 200));
  ck('...a Maps link that opens THE place, by its Google id', /google\.com\/maps\/search\/\?api=1&amp;query=Cafe%20Italya%20Jerusalem&amp;query_place_id=ChIJcafeItalya0001/.test(h), (h.match(/href="[^"]*maps[^"]*"/) || [''])[0]);
  ck('...and HIS OWN invitation, in the words dan chose: the code made for Test3 is the one in his email',
    !!inv && /I keep my recommendations on Trustnet\. Join me there:/.test(h) && h.indexOf('https://trustnetsocial.com/i/' + inv.token) > -1 && r.res('m-test3').invite_url === 'https://trustnetsocial.com/i/' + inv.token, JSON.stringify(r.rec.invites));

  r = await runFn(DAN, { rec_id: 'r1', member_ids: ['m-yael'] });
  const invY = r.rec.invites.find((x) => x.member === 'm-yael');
  ck('Yael, added by WhatsApp, before Meta has approved a template: nothing is sent, and it says why', r.was.length === 0 && r.res('m-yael').ok === false && r.res('m-yael').error === 'whatsapp_template_pending', JSON.stringify(r.out));
  ck('...with her invitation already made, for the app’s tap-to-send', !!invY && r.res('m-yael').invite_url === 'https://trustnetsocial.com/i/' + invY.token, JSON.stringify(r.out));

  r = await runFn(DAN, { rec_id: 'r1', member_ids: ['m-yael'] }, { template: 'trustnet_rec_v1' });
  const w = r.was[0] || { body: {} }, wt = w.body.template || {}, invW = r.rec.invites.find((x) => x.member === 'm-yael');
  const params = ((wt.components || [])[0] || { parameters: [] }).parameters.map((p) => p.text);
  ck('once the template is approved: Trustnet sends Yael a WhatsApp, by that template, to her number', r.was.length === 1 && w.body.to === '+972501112233' && wt.name === 'trustnet_rec_v1' && r.res('m-yael').ok === true, JSON.stringify(w.body).slice(0, 200));
  ck('...naming who, what and where, with her own invitation', !!invW && JSON.stringify(params) === JSON.stringify(['dan shapiro', 'Cafe Italya · Jerusalem', 'https://trustnetsocial.com/i/' + invW.token]), JSON.stringify(params));

  r = await runFn(DAN, { rec_id: 'r1', member_ids: ['m-tal'] });
  ck('a friend already on Trustnet is not emailed (the app sends those in the app)', r.mails.length === 0 && r.res('m-tal').error === 'on_trustnet' && !r.rec.invites.length, JSON.stringify(r.out));
  r = await runFn(DAN, { rec_id: 'r1', member_ids: ['m-theirs', 'm-test3'] });
  ck('someone else’s member is refused; dan’s own in the same press still goes', r.res('m-theirs').error === 'not_your_member' && r.mails.length === 1 && r.mails[0].body.to === 'test3@example.com', JSON.stringify(r.out));
  r = await runFn(DAN, { rec_id: 'r-other', member_ids: ['m-test3'] });
  ck('someone else’s item is refused, and nothing is sent', r.status === 403 && r.mails.length === 0, 'status ' + r.status);
  r = await runFn(DAN, { rec_id: 'r1', member_ids: Array.from({ length: 26 }, (_, i) => 'm' + i) });
  ck('more than 25 people in one press is refused', r.status === 400 && r.out.error === 'too_many_people', JSON.stringify(r.out));
  r = await runFn(DAN, { rec_id: 'r1', member_ids: ['m-test3'] }, { refuseInvite: true });
  ck('an invitation the database will not make never stops the recommendation: it goes without one', r.mails.length === 1 && r.res('m-test3').ok === true && r.res('m-test3').invite_url === '' && !/Join me there/.test(String((r.mails[0] || { body: {} }).body.html)), JSON.stringify(r.out));
  r = await runFn(DAN, { rec_id: 'r1', member_ids: ['m-test3'] }, { resendFails: true });
  ck('Resend refusing is a failure with its reason, never a quiet success', r.res('m-test3').ok === false && /email_403/.test(r.res('m-test3').error || ''), JSON.stringify(r.out));
}

// ── 2. the real app ─────────────────────────────────────────────────────────
let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) { playwright = null; }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
const UID = '00000000-0000-4000-8000-00000000da00';
function mint() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'dan@example.com' }) + '.c2ln';
  users[at] = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'dan@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
// dan's dining circle as it is: three friends on Trustnet, Test3 by email, and
// a WhatsApp friend who is not on Trustnet either.
const M = (id, name, method, value, linked) => ({ id, owner_id: UID, circle_id: 'c-din', name, avatar: name[0], avatar_color: 'var(--circle-2)', contact_method: method, contact_value: value,
  trust_basis: '', response_rate: 'high', is_external_source: false, linked_user_id: linked || null, person_id: 'p-' + id, created_at: new Date().toISOString() });
const MEMBERS = [M('m1', 'dan test', 'whatsapp', '+972500000001', 'u-1'), M('m2', 'Tal Shapiro', 'whatsapp', '+972500000002', 'u-2'), M('m3', 'dan test2', 'email', 'test2@example.com', 'u-3'),
  M('m4', 'Test3', 'email', 'test3@example.com'), M('m5', 'Yael', 'whatsapp', '+972501112233')]
  // Sixteen, as theme-sim: with five the result fitted under Send without any
  // scroll, and sabotage 8 (the scroll removed) passed. Never ticked.
  .concat(['Noa', 'Avi', 'Ruth', 'Eli', 'Maya', 'Omer', 'Dana', 'Gil', 'Shira', 'Yoni', 'Lior'].map(function (n, i) { return M('f' + i, n, 'whatsapp', '+9725000001' + (10 + i), 'u-f' + i); }));
const NAMES = ['Cafe Italya', 'Machneyuda', 'Mona', 'Hatch', 'Azura', 'Pepito', 'Abu Shukri', 'Morris', 'Talbiye', 'Eucalyptus', 'Chakra', 'Satya'];
async function open(browser, mode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
  // FROM TRUSTNET (v0.108.0). This sim is about Trustnet sending; since
  // v0.108.0 a WhatsApp friend gets it that way only when the switch says
  // From Trustnet (it starts on From my WhatsApp). whatsapp-choice-sim holds
  // the switch and its default; here it is set the way this sim describes.
  await ctx.addInitScript(() => { try { localStorage.setItem('tn_wa_way', 'trustnet'); } catch (e) {} });
  const w = { sendRec: [], invites: [], inApp: [] };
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
    let a = {}; try { a = JSON.parse(req.postData() || '{}'); } catch (e) {}
    const me = users[String(req.headers()['authorization'] || '').replace(/^Bearer /, '')];
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (!me) return json(p.indexOf('/rest/v1/') === 0 ? [] : {});
    if (p.endsWith('/functions/v1/send-rec')) {
      w.sendRec.push(a);
      if (mode === 'down') return json({ error: 'boom' }, 500);
      // As send-rec answers: email delivered, WhatsApp waiting for its template - both with an invitation made.
      return json({ engine: 'send-rec-v1', results: (a.member_ids || []).map((id) => {
        const mm = MEMBERS.find((x) => x.id === id) || {};
        const url = 'https://trustnetsocial.com/i/' + crypto.createHash('md5').update('inv-' + id).digest('hex');
        return mm.contact_method === 'email' ? { member_id: id, channel: 'email', ok: true, invite_url: url } : { member_id: id, channel: 'whatsapp', ok: false, error: 'whatsapp_template_pending', invite_url: url };
      }) });
    }
    if (p === '/rest/v1/rpc/create_personal_invite') { w.invites.push(a); return json(a.p_token); }
    if (p === '/rest/v1/rpc/send_rec_to_member') { w.inApp.push(a.p_member_id); return json({ ok: true }); }
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: UID, name: 'dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', phone: '+972500000009', joined_date: '2026-07-03', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([{ id: 'c-din', owner_id: UID, name: 'dining', domain: 'dining', description: '', color: 'var(--circle-3)', location: '', created_at: now, updated_at: now }]);
    if (p === '/rest/v1/members' && m === 'GET') return json(MEMBERS);
    if (p === '/rest/v1/recommendations' && m === 'GET') return json(NAMES.map((n, i) => ({ id: 'r' + i, owner_id: UID, canonical_id: 'k' + i, circle_id: 'c-din', note: i ? '' : 'Ask for the window table.', status: 'saved', rating: 0, tags: [], rec_date: '2026-11-01', created_at: now, shared_to_network: true })));
    if (p === '/rest/v1/canonicals' && m === 'GET') return json(NAMES.map((n, i) => ({ id: 'k' + i, type: 'place', name: n, kind: 'restaurant', category: null, location: 'Jerusalem', description: null, image_emoji: '📌', primary_category: 'dining', ai_tags: [], website_url: null, google_url: null, linkedin_url: null, image_url: null, phone: null, google_place_id: null, created_by: UID, search_doc: 'x' })));
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(p.endsWith('link_me') ? 0 : null);
    if (p.indexOf('/rest/v1/') === 0) return json([]);
    return json({});
  });
  const pg = await ctx.newPage();
  // THROTTLE=N slows this browser's CPU N times (a slow phone) without loading
  // the machine: four browsers at once took the whole session down, 6 Dec.
  if (Number(process.env.THROTTLE) > 1) {
    const cdp = await ctx.newCDPSession(pg);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.THROTTLE) });
  }
  const errors = [];
  pg.on('pageerror', (e) => errors.push(String(e.message)));
  const ready = async () => {
    await pg.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !(ls && getComputedStyle(ls).display !== 'none' && ls.style.opacity !== '0'); }, null, { timeout: 15000 }).catch(() => {});
    return pg.evaluate(async () => !!(await sb.auth.getSession()).data.session).catch(() => false);
  };
  await pg.goto('https://trustnetsocial.com/'); await ready();
  await pg.evaluate(async (s) => { await sb.auth.setSession(s); }, mint());
  await pg.reload(); let ok = await ready();
  // The data, not a fixed wait: under four browsers at once the FIRST page of a
  // run was still loading when the steps began, and scenario A alone failed.
  ok = ok && await pg.waitForFunction(() => typeof AppState !== 'undefined' && AppState.userRecs && AppState.userRecs.length > 0
    && AppState.userMembers && AppState.userMembers.length > 0 && !!document.querySelector('.mfab'), null, { timeout: 20000 }).then(() => true, () => false);
  await pg.waitForTimeout(300);
  return { ctx, pg, w, ok, errors };
}
// What the person can SEE after a send: the result's text, whether it is on the
// screen and not under the button held at the foot of it, and its buttons.
const seen = (pg, id) => pg.evaluate((id) => {
  const el = document.getElementById(id);
  if (!el || !el.innerText.trim()) return { text: '', onScreen: false, links: [] };
  const r = el.getBoundingClientRect();
  const x = r.left + Math.min(40, r.width / 2), y = r.top + Math.min(10, r.height / 2);
  const hit = document.elementFromPoint(x, y);
  return { text: el.innerText.replace(/\s+/g, ' ').trim(), onScreen: r.top >= 0 && r.bottom <= window.innerHeight && !!hit && el.contains(hit),
    links: Array.prototype.map.call(el.querySelectorAll('a'), (a) => ({ label: a.innerText.trim(), href: a.getAttribute('href') })) };
}, id).catch(() => ({ text: '', onScreen: false, links: [] }));
const ticked = (pg, sel) => pg.evaluate((sel) => Array.prototype.filter.call(document.querySelectorAll(sel), (b) => b.checked).map((b) => b.dataset.memberId), sel).catch(() => []);
async function recommendTo(s, who) {
  // Each step waits for what it needs, not for a fixed time: four browsers at
  // once outran fixed half-second waits (first run of the sabotages, 6 Dec).
  const pg = s.pg, T = { timeout: 8000 };
  await pg.click('.mfab', T).catch(() => {});
  await pg.click('.modal [data-action="fab-recommend"]', T).catch(() => {});
  await pg.waitForSelector('#q-item-search', T).catch(() => {});
  await pg.fill('#q-item-search', 'Cafe').catch(() => {}); await pg.dispatchEvent('#q-item-search', 'input').catch(() => {});
  await pg.click('[data-action="q-pick-item"][data-rec-id="r0"]', T).catch(() => {});
  await pg.waitForSelector('.qw-cb', T).catch(() => {});
  await pg.evaluate((who) => { document.querySelectorAll('.qw-cb').forEach((b) => { const want = who.indexOf(b.dataset.memberId) > -1; if (b.checked !== want) b.click(); }); }, who);
  await pg.click('#q-send', T).catch((e) => { s.why = 'send not pressed: ' + e.message.slice(0, 120); });
  await pg.waitForFunction(() => { const r = document.getElementById('q-result'); return r && r.innerText.trim(); }, null, T).catch(() => {});
  await pg.waitForTimeout(400);
  if (process.env.DIAG) console.log('  DIAG', JSON.stringify(await pg.evaluate(() => ({ view: AppState.currentView, mode: AppState.queryMode, item: AppState.queryItemId,
    picked: (document.getElementById('q-item-picked') || {}).innerText, ticked: Array.prototype.filter.call(document.querySelectorAll('.qw-cb'), (b) => b.checked).map((b) => b.dataset.memberId),
    send: (document.getElementById('q-send') || {}).textContent, dis: (document.getElementById('q-send') || {}).disabled, result: (document.getElementById('q-result') || {}).innerText }))), s.why || '');
}
const msgOf = (link) => { const h = (link && link.href) || ''; const q = h.indexOf('wa.me/') > -1 ? (h.split('?text=')[1] || '') : (h.split('&body=')[1] || ''); try { return decodeURIComponent(q); } catch (e) { return ''; } };

async function section2(browser) {
  console.log('\n2  the real app at iPhone size (390 x 664), signed in as dan, his dining circle');
  // ── A. Recommend to Test3, added by email ─────────────────────────────────
  let s = await open(browser, 'ok');
  await recommendTo(s, ['m4']);
  let o = await seen(s.pg, 'q-result');
  ck('[precondition] signed in; Recommend opened, Cafe Italya picked, only Test3 ticked, Send pressed', s.ok && !!o.text, 'session ' + s.ok + ', result "' + o.text + '"');
  ck('Recommend hands Test3 to Trustnet to send: send-rec, once, with the item and Test3', s.w.sendRec.length === 1 && s.w.sendRec[0].rec_id === 'r0' && JSON.stringify(s.w.sendRec[0].member_ids) === '["m4"]', JSON.stringify(s.w.sendRec));
  ck('...and the app makes no invitation of its own: the server made his', s.w.invites.length === 0, JSON.stringify(s.w.invites));
  ck('the screen says it went: "Sent to 1 person", Test3 by email, with an invitation', /Sent to 1 person/.test(o.text) && /Test3 by email, with an invitation to join/.test(o.text), o.text);
  ck('...ON the screen, not under the Send button or below it', o.onScreen, JSON.stringify(o));
  // The scroll alone also brings it on screen in Chrome (sabotage 7 first passed
  // for that reason); the result ABOVE Send does not depend on any scroll.
  const order = await s.pg.evaluate(() => { const r = document.getElementById('q-result'), b = document.getElementById('q-send');
    return r && b ? { result: Math.round(r.getBoundingClientRect().top), send: Math.round(b.getBoundingClientRect().top) } : null; }).catch(() => null);
  ck('...and it sits ABOVE the Send button, beside what was pressed', !!order && order.result < order.send, JSON.stringify(order));
  ck('...with no button left asking dan to email him himself', !o.links.some((l) => /^mailto:/.test(l.href || '')), JSON.stringify(o.links));
  ck('Test3 is unticked, so a second press cannot send it twice', (await ticked(s.pg, '.qw-cb')).indexOf('m4') < 0, JSON.stringify(await ticked(s.pg, '.qw-cb')));
  ck('no error in the app', s.errors.length === 0, s.errors.join(' | '));
  await s.ctx.close();

  // ── B. Recommend to Yael, added by WhatsApp, before the template ──────────
  s = await open(browser, 'ok');
  await recommendTo(s, ['m5']);
  o = await seen(s.pg, 'q-result');
  const wa = o.links.find((l) => /WhatsApp Yael/.test(l.label));
  ck('WhatsApp before Meta’s approval: Trustnet is asked first, then a WhatsApp Yael button, on the screen', s.w.sendRec.length === 1 && !!wa && o.onScreen, JSON.stringify({ calls: s.w.sendRec.length, o }));
  ck('...whose message carries the invitation the SERVER made, and the app makes no second one',
    !!wa && msgOf(wa).indexOf('https://trustnetsocial.com/i/' + crypto.createHash('md5').update('inv-m5').digest('hex')) > -1 && s.w.invites.length === 0, JSON.stringify({ msg: msgOf(wa).slice(-80), invites: s.w.invites }));
  await s.ctx.close();

  // ── C. Trustnet unreachable ───────────────────────────────────────────────
  s = await open(browser, 'down');
  await recommendTo(s, ['m4']);
  o = await seen(s.pg, 'q-result');
  const em = o.links.find((l) => /Email Test3/.test(l.label));
  ck('[must not change] with Trustnet unreachable, the old way still works: an Email Test3 button with his own invitation',
    !!em && /Join me there:\nhttps:\/\/trustnetsocial\.com\/i\/[0-9a-f]{32}/.test(msgOf(em)) && s.w.invites.length === 1, JSON.stringify({ links: o.links.map((l) => l.label), invites: s.w.invites.length }));
  ck('...and that button is on the screen', o.onScreen, JSON.stringify(o));
  await s.ctx.close();

  // ── D. Send from Saved: Test3 and dan test2 (on Trustnet) ─────────────────
  s = await open(browser, 'ok');
  await s.pg.evaluate(() => { showView('library'); openModal('share-rec', { recId: 'r0' }); }).catch(() => {});
  await s.pg.waitForSelector('.sr-cb', { timeout: 8000 }).catch(() => {});
  await s.pg.evaluate(() => { document.querySelectorAll('.sr-cb').forEach((b) => { b.checked = ['m3', 'm4', 'm5'].indexOf(b.dataset.memberId) > -1; }); srUpdateSendButton(); }).catch(() => {});
  await s.pg.click('#sr-send', { timeout: 8000 }).catch(() => {});
  await s.pg.waitForFunction(() => { const r = document.getElementById('sr-result'); return r && r.innerText.trim(); }, null, { timeout: 8000 }).catch(() => {});
  await s.pg.waitForTimeout(400);
  o = await seen(s.pg, 'sr-result');
  ck('Send from Saved: Test3 and Yael go to Trustnet to send, dan test2 in the app as before', JSON.stringify((s.w.sendRec[0] || {}).member_ids) === '["m4","m5"]' && s.w.inApp.join() === 'm3', JSON.stringify({ sendRec: s.w.sendRec, inApp: s.w.inApp }));
  // Yael (template pending) adds the tap-to-send line: the result no longer fits
  // under Send, and only the scroll brings it, and her button, into view.
  ck('...and it says so, on the screen: Sent to 2 people, Test3 by email, and a WhatsApp Yael button', /Sent to 2 people/.test(o.text) && /Test3 by email/.test(o.text) && o.links.some((l) => /WhatsApp Yael/.test(l.label)) && o.onScreen, JSON.stringify(o));
  await s.ctx.close();

  // ── E. every door that recommends goes through the one function ───────────
  const code = files.app.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  ck('[read from the source, said so] all three doors - Recommend, Send from Saved, Save-and-send - call sendRecToMany',
    (code.match(/await sendRecToMany\(/g) || []).length === 3);
}

(async () => {
  await section1();
  if (!playwright) { ck('Playwright is installed in e2e/node_modules', false); }
  else {
    const browser = await playwright.chromium.launch({ headless: true });
    try { await section2(browser); } catch (e) { ck('the run completed', false, e.message); } finally { await browser.close(); }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FATAL ' + e.message); process.exit(1); });
