// rec-invite-sim.js - a recommendation to a friend not on Trustnet carries their own invitation (v0.106.2).
//
// dan, 1 Dec 2026: "when i reccomend to a friend he gets the recommendation but
// not the invitation and link to join Trusnet". Since v0.22.0 (Jul 2026) the
// message was the item, the note and a Maps link, nothing else, on every path
// that recommends to someone not on Trustnet - the Save sheet's "Also send it
// to people", Send from Saved, and the Recommend screen all go through ONE
// function, sendRecToMany. Each WhatsApp or email friend now gets a link of
// their own (0059, personalInviteLink) in the words dan picked: "I keep my
// recommendations on Trustnet. Join me there:".
//
// RUNS THE REAL APP in Chrome at 390px, signed in, against a stub server that
// records every request: Send from Saved, three friends ticked - one on
// WhatsApp, one by email, one already on Trustnet - and the messages read off
// the buttons the app draws. Then the same with the invitation link refused
// by the server for one friend. The other two doors are held to the same
// function STRUCTURALLY (section 2 says so): they call sendRecToMany, and the
// only other recShareText call builds nothing that is sent.
//
//   node simulation_suite/rec-invite-sim.js               web/index.html
//   node simulation_suite/rec-invite-sim.js --old         pre-v0.106.2/ - MUST FAIL
//   node simulation_suite/rec-invite-sim.js --sabotage=N  N = 1..4 - MUST FAIL
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const SAB = (process.argv.find((a) => a.indexOf('--sabotage=') === 0) || '').split('=')[1] || '';

let pass = 0, fail = 0;
const ck = (n, c, x) => { if (c) { pass++; console.log('  ok    ' + n); } else { fail++; console.log('  FAIL  ' + n + (x === undefined ? '' : '   ' + String(x).slice(0, 260))); } };

let page = fs.readFileSync(OLD ? path.join(__dirname, 'pre-v0.106.2', 'index.html') : path.join(REPO, 'web', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
// A sabotage whose text is not there exactly once may change nothing and still
// call itself a sabotage (signout-sim, 7 Nov): counted, not assumed.
const SABOTAGES = {
  1: ["    + (inviteUrl ? '\\n\\nI keep my recommendations on Trustnet. Join me there:\\n' + inviteUrl : '');", "    ;"],
  // 2 and 4 name the whole line: its call alone also occurs in the Invite button.
  2: ["const inviteUrl = m.linkedUserId ? '' : await personalInviteLink(m.id, newInviteToken());", "const inviteUrl = '';"],
  3: ["  if (r.noInvite && r.noInvite.length) {", "  if (false) {"],
  4: ["const inviteUrl = m.linkedUserId ? '' : await personalInviteLink(m.id, newInviteToken());", "const inviteUrl = m.linkedUserId ? '' : await personalInviteLink(targets[0].memberId, newInviteToken());"],
};
if (SAB) {
  const s = SABOTAGES[SAB];
  if (!s) { console.log('no sabotage ' + SAB); process.exit(2); }
  const n = page.split(s[0]).length - 1;
  if (n !== 1) { console.log('SABOTAGE ' + SAB + ' text occurs ' + n + ' times, not once - fix the sabotage'); process.exit(2); }
  page = page.replace(s[0], s[1]);
}
const html = Buffer.from(page, 'utf8');
const version = (page.match(/const APP_VERSION = '([^']+)'/) || [])[1] || '';
console.log('\n── a recommendation to a friend not on Trustnet carries their own invitation ── '
  + (OLD ? 'BASELINE pre-v0.106.2 (must FAIL)' : SAB ? 'SABOTAGE ' + SAB + ' (must FAIL)' : version) + ' ──\n');

let playwright;
try { playwright = require(path.join(REPO, 'e2e', 'node_modules', 'playwright')); } catch (e) { playwright = null; }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const users = {};
const UID = '00000000-0000-4000-8000-0000000000d1';
function mint() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const at = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, iat: exp - 3600, role: 'authenticated', aud: 'authenticated', email: 'dan@example.com' }) + '.c2ln';
  users[at] = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'dan@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: at, refresh_token: crypto.randomBytes(12).toString('hex') };
}
const MEMBERS = [
  { id: 'm-tal', name: 'Tal', contact_method: 'whatsapp', contact_value: '+972501234567', linked_user_id: null },
  { id: 'm-noa', name: 'Noa', contact_method: 'email', contact_value: 'noa@example.com', linked_user_id: null },
  { id: 'm-gil', name: 'Gil', contact_method: 'whatsapp', contact_value: '+972507654321', linked_user_id: 'user-gil' },
];
async function open(browser, refuseInviteFor) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const w = { log: [], invites: [], inApp: [] };
  const now = new Date().toISOString();
  await ctx.route('https://trustnetsocial.com/**', (r) => { const p = new URL(r.request().url()).pathname;
    if (p === '/' || p === '/index.html') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (p === '/version.json') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version }) });
    const f = path.join(REPO, 'web', p.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f) });
    return r.fulfill({ status: 404, body: '' }); });
  await ctx.route('https://kgsdtfrcyjrxeyqqxoic.supabase.co/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (o, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(o) }).catch(() => {});
    if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    let body = ''; try { body = req.postData() || ''; } catch (e) { body = ''; }
    w.log.push({ m, p, body: String(body).slice(0, 600) });
    const me = users[String(req.headers()['authorization'] || '').replace(/^Bearer /, '')];
    if (p === '/auth/v1/user') return me ? json(me) : json({ msg: 'invalid' }, 401);
    if (!me) return json(p.indexOf('/rest/v1/') === 0 ? [] : {});
    if (p === '/rest/v1/rpc/create_personal_invite') {
      let a = {}; try { a = JSON.parse(body); } catch (e) {}
      w.invites.push(a);
      if (refuseInviteFor && a.p_member_id === refuseInviteFor) return json({ message: 'not your member', code: 'P0001' }, 400);
      return json(a.p_token);
    }
    if (p === '/rest/v1/rpc/send_rec_to_member') { let a = {}; try { a = JSON.parse(body); } catch (e) {} w.inApp.push(a.p_member_id); return json({ ok: true }); }
    if (p === '/rest/v1/users' && m === 'GET') return json([{ id: UID, name: 'Dan', avatar: 'D', avatar_color: 'var(--circle-1)', email: 'dan@example.com', joined_date: '2026-10-10', share_by_default: true }]);
    if (p === '/rest/v1/circles' && m === 'GET') return json([{ id: 'c1', owner_id: UID, name: 'Travel', domain: 'travel', description: '', color: 'var(--circle-3)', location: '', created_at: now, updated_at: now }]);
    if (p === '/rest/v1/members' && m === 'GET') return json(MEMBERS.map((x) => Object.assign({ owner_id: UID, circle_id: 'c1', avatar: x.name[0], avatar_color: 'var(--circle-2)', trust_basis: '', response_rate: 'high', is_external_source: false, created_at: now }, x)));
    if (p === '/rest/v1/recommendations' && m === 'GET') return json([{ id: 'r1', owner_id: UID, canonical_id: 'k1', circle_id: 'c1', note: 'Stay at least three nights.', status: 'saved', rating: 5, tags: [], rec_date: '2026-11-20', created_at: now }]);
    if (p === '/rest/v1/canonicals' && m === 'GET') return json([{ id: 'k1', type: 'place', name: 'Masseria Morrone', location: 'Ostuni, Italy', primary_category: 'travel', kind: 'hotel', created_by: UID, search_doc: 'x' }]);
    if (p.indexOf('/rest/v1/rpc/') === 0) return json(p.endsWith('link_me') ? 0 : null);
    if (p.indexOf('/rest/v1/') === 0) return json([]);
    return json({});
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => w.log.push({ m: 'PAGEERROR', p: String(e.message) }));
  const ready = async () => {
    await pg.waitForFunction(() => { const ls = document.getElementById('loading-screen'); return !(ls && getComputedStyle(ls).display !== 'none' && ls.style.opacity !== '0'); }, null, { timeout: 15000 }).catch(() => {});
    return pg.evaluate(async () => !!(await sb.auth.getSession()).data.session);
  };
  await pg.goto('https://trustnetsocial.com/'); await ready();
  await pg.evaluate(async (s) => { await sb.auth.setSession(s); }, mint());
  await pg.reload(); const ok = await ready(); await pg.waitForTimeout(800);
  return { ctx, pg, w, ok };
}
// Send from Saved, everyone ticked, and what the app then draws.
async function sendFromSaved(browser, refuseInviteFor) {
  const s = await open(browser, refuseInviteFor);
  await s.pg.evaluate(() => { showView('library'); openModal('share-rec', { recId: 'r1' }); });
  await s.pg.waitForTimeout(400);
  const rows = await s.pg.evaluate(() => Array.from(document.querySelectorAll('.sr-cb')).map((b) => ({ id: b.dataset.memberId, ch: b.dataset.channel, off: b.disabled })));
  await s.pg.evaluate(() => { document.querySelectorAll('.sr-cb').forEach((b) => { if (!b.disabled) b.checked = true; }); srUpdateSendButton(); });
  try { await s.pg.click('#sr-send', { timeout: 2500 }); } catch (e) {}
  await s.pg.waitForTimeout(1500);
  const out = await s.pg.evaluate(() => {
    const res = document.getElementById('sr-result');
    return { text: res ? res.innerText : '', links: res ? Array.from(res.querySelectorAll('a')).map((a) => ({ label: a.innerText, href: a.getAttribute('href') })) : [] };
  });
  const errors = s.w.log.filter((l) => l.m === 'PAGEERROR').map((l) => l.p);
  await s.ctx.close();
  return { ok: s.ok, rows, out, invites: s.w.invites, inApp: s.w.inApp, errors };
}
const message = (link) => {
  if (!link) return '';
  const h = link.href || '';
  const q = h.indexOf('wa.me/') > -1 ? (h.split('?text=')[1] || '') : (h.split('&body=')[1] || '');
  try { return decodeURIComponent(q); } catch (e) { return ''; }
};

(async () => {
  if (!playwright) { ck('Playwright is installed in e2e/node_modules', false); console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(1); }
  const browser = await playwright.chromium.launch({ channel: 'chrome', headless: true });
  try {
    console.log('1  Send from Saved: Tal on WhatsApp, Noa by email, Gil already on Trustnet (the real app)');
    let r = await sendFromSaved(browser, null);
    ck('[precondition] the real app booted signed in, the three friends listed with their channels',
       r.ok && JSON.stringify(r.rows.map((x) => x.ch)) === '["whatsapp","email","app"]', JSON.stringify(r));
    const wa = r.out.links.find((l) => /WhatsApp Tal/.test(l.label));
    const em = r.out.links.find((l) => /Email Noa/.test(l.label));
    ck('[precondition] one-tap buttons for Tal and Noa, and Gil sent in the app', !!wa && !!em && r.inApp.join() === 'm-gil', JSON.stringify({ links: r.out.links.map((l) => l.label), inApp: r.inApp }));
    const tTal = message(wa), tNoa = message(em);
    ck('[must not change] the message still carries the item, the note and the Maps link',
       /Masseria Morrone · Ostuni, Italy/.test(tTal) && /Stay at least three nights\./.test(tTal) && /google\.com\/maps/.test(tTal), tTal);
    const invTal = r.invites.find((a) => a.p_member_id === 'm-tal');
    const invNoa = r.invites.find((a) => a.p_member_id === 'm-noa');
    ck('Tal’s WhatsApp message invites him, in the words dan chose', /\n\nI keep my recommendations on Trustnet\. Join me there:\nhttps:\/\/trustnetsocial\.com\/i\/[0-9a-f]{32}$/.test(tTal), tTal);
    ck('...with a link of HIS OWN: the code recorded for Tal is the one in his message', !!invTal && tTal.indexOf('/i/' + invTal.p_token) > -1, JSON.stringify({ invTal, tail: tTal.slice(-60) }));
    ck('Noa’s email invites her the same way, with her own link', !!invNoa && /Join me there:/.test(tNoa) && tNoa.indexOf('/i/' + invNoa.p_token) > -1, tNoa.slice(-120));
    ck('two friends, two different links', !!invTal && !!invNoa && invTal.p_token !== invNoa.p_token, JSON.stringify(r.invites));
    ck('Gil, already on Trustnet, gets it in his Inbox and no invitation is made for him', !r.invites.some((a) => a.p_member_id === 'm-gil'), JSON.stringify(r.invites));
    ck('no error on the page', !r.errors.length, r.errors.join(' | '));

    console.log('\n2  an invitation link the server will not make never stops the recommendation');
    r = await sendFromSaved(browser, 'm-noa');
    const em2 = r.out.links.find((l) => /Email Noa/.test(l.label));
    const tNoa2 = message(em2);
    ck('Noa’s email button is still there, with the recommendation', !!em2 && /Masseria Morrone/.test(tNoa2), JSON.stringify(r.out.links.map((l) => l.label)));
    ck('...without a broken invitation in it', !!em2 && !/Join me there|\/i\//.test(tNoa2), tNoa2.slice(-120));
    ck('...and the screen says she gets it without the invitation', /invitation to Trustnet could not be added for Noa/.test(r.out.text), r.out.text);
    ck('Tal’s still carries his', /Join me there:\nhttps:\/\/trustnetsocial\.com\/i\//.test(message(r.out.links.find((l) => /WhatsApp Tal/.test(l.label)))));
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally { await browser.close(); }

  // ── the other doors, by structure (comments removed before reading) ──────
  console.log('\n3  every door that recommends to a friend goes through the one function (structural)');
  const code = page.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  const callers = (code.match(/sendRecToMany\(/g) || []).length;
  ck('[must not change] Send from Saved, the Recommend screen and the Save sheet all call sendRecToMany', callers === 4, callers + ' occurrences (one is the definition)');
  const uses = code.split('recShareText(').length - 1;
  const sentUse = /recShareText\(rec, can, inviteUrl\)/.test(code);
  ck('the message that is SENT is built with the friend’s invitation', sentUse, 'recShareText( occurs ' + uses + ' times');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL  the run completed   ' + e.message); console.log('\n' + pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
