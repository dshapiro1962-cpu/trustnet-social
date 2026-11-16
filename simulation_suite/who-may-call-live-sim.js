// who-may-call-live-sim.js - only the server vouches for a phone or an email (0060).
//
// Runs against the REAL database, inside one transaction that is ALWAYS rolled
// back. It proves the environment (RLS refuses a write to someone else's row)
// before it claims anything, and it asserts ROW OUTCOMES, never the absence of
// an error.
//
//   node simulation_suite/who-may-call-live-sim.js                  the database as it is
//   node simulation_suite/who-may-call-live-sim.js --with-migration run 0060 inside the
//        transaction first: the dry run, with every changed function EXECUTED
//   node simulation_suite/who-may-call-live-sim.js --old            CONTROL: put back what
//        was live before 0060 (fn-pre-0060/) inside the transaction. MUST FAIL.
//   node simulation_suite/who-may-call-live-sim.js --sabotage=N     disable one mechanism
//        (1-5, listed in SABOTAGES). Each MUST FAIL, on the check it names.
//
// WHY THIS EXISTS. 0058 granted record_invite_claim to service_role and
// codeless-sim.js checked that the migration granted it to nobody else. Both
// were about the GRANT. Postgres gives EXECUTE to PUBLIC on every new function
// and Supabase adds anon and authenticated, so what nobody grants, everybody
// has. Only asking the database "may anon run this?" - or running it as anon -
// tells the truth. This sim does both.
//
// Exit 0 all passed, 1 a check failed, 2 no TRUSTNET_DB_URL.
const fs = require('fs');
const path = require('path');
const REPO = path.join(__dirname, '..');
const OLD = process.argv.includes('--old');
const WITH = process.argv.includes('--with-migration');
const SAB = Number((process.argv.find((a) => /^--sabotage=\d+$/.test(a)) || '=0').split('=')[1]);
const MIG = path.join(REPO, 'migrations', '0060_only_the_server_vouches_for_a_phone.sql');
const PRE = path.join(__dirname, 'fn-pre-0060', 'link_member_on_signup.sql');

const envPath = path.join(REPO, '.env.local');
const m0 = fs.existsSync(envPath) && fs.readFileSync(envPath, 'utf8').match(/^\s*TRUSTNET_DB_URL\s*=\s*(.+)\s*$/m);
if (!m0) { console.log('no TRUSTNET_DB_URL - skipped'); process.exit(2); }

// What 0060 closed, and how --old opens it again. accept_invite_on_signup was
// the fifth; 0063 dropped it with the retired accept-invite function (16 Nov
// 2026), so there is nothing left to call.
const CLOSED = [
  ['record_invite_claim(text,text,text)', `select public.record_invite_claim('probe-not-a-token', '+15550100901', 'Probe')`],
  ['record_invite_claim(text,text)', `select public.record_invite_claim('probe-not-a-token', '+15550100901')`],
  ['resolve_fold(uuid,boolean,uuid)', `select public.resolve_fold('00000000-0000-0000-0000-000000000000'::uuid, true, '00000000-0000-0000-0000-000000000000'::uuid)`],
  ['unmerge(uuid,uuid)', `select public.unmerge('00000000-0000-0000-0000-000000000000'::uuid, '00000000-0000-0000-0000-000000000000'::uuid)`],
];
const SABOTAGES = {
  1: ['record_invite_claim(text,text,text) granted to anon again', `grant execute on function public.record_invite_claim(text, text, text) to anon`],
  2: ['only the OLD two-argument form granted to anon again', `grant execute on function public.record_invite_claim(text, text) to anon`],
  3: ['link_member_on_signup takes its arguments again', null],          // body from fn-pre-0060/
  4: ['users.email guard removed', `drop trigger if exists trg_users_email_is_signin on public.users`],
  5: ['resolve_fold granted to everyone again', `grant execute on function public.resolve_fold(uuid, boolean, uuid) to public`],
};

// Elevated (SECURITY DEFINER) functions a signed-out caller may run, each a
// DECISION. A new one fails this sim until someone puts it in a list.
const SIGNED_OUT_BY_DESIGN = [      // keyed on a secret the caller holds
  'mint_signin_token', 'mint_join_token', 'claim_status', 'invite_preview', 'personal_invite_preview',
  'short_link_token', 'connector_draft_view', 'connector_draft_claim', 'connector_draft_discard', 'connector_owner',
  // bump_list_views was here until 0063 dropped it with public-list (16 Nov 2026)
];
const CHECKS_THE_CALLER = [         // read auth.uid(); a signed-out caller gets nothing
  'accept_personal_invite', 'adopt_my_name', 'correct_category', 'create_personal_invite', 'get_or_create_circle_link',
  'join_circle_via_link', 'link_member', 'link_member_to_existing_user', 'mark_response_saved', 'mint_connector_token',
  'my_answered_queries', 'network_feed', 'refresh_member_links', 'resolve_contact', 'resolve_contacts', 'resolve_query',
  'revoke_circle_link', 'search_my_people', 'send_rec_to_member',
];

let pass = 0, fail = 0;
const failed = [];
const ck = (name, ok, detail) => {
  if (ok) pass++; else { fail++; failed.push(name); }
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail !== undefined && !ok ? '   [' + String(detail).slice(0, 200) + ']' : ''));
};

(async () => {
  const { Client } = require(path.join(REPO, 'tools', 'node_modules', 'pg'));
  const c = new Client({ connectionString: m0[1].trim().replace(/^["']|["']$/g, ''), ssl: { rejectUnauthorized: false } });
  await c.connect();
  await c.query('begin');
  let sp = 0;
  // Run one statement; report whether it was REFUSED for lack of privilege.
  const denied = async (sql, params) => {
    const s = 'p' + (++sp);
    await c.query('savepoint ' + s);
    try { await c.query(sql, params); await c.query('release savepoint ' + s); return { denied: false, code: 'ran' }; }
    catch (e) { await c.query('rollback to savepoint ' + s); return { denied: e.code === '42501', code: e.code + ' ' + e.message.slice(0, 90) }; }
  };
  const asUser = async (uid, email) => {
    await c.query('reset role');
    await c.query('set local role authenticated');
    await c.query("select set_config('request.jwt.claims', json_build_object('sub',$1::text,'role','authenticated','email',$2::text)::text, true)", [uid, email]);
  };
  const asAnon = async () => {
    await c.query('reset role');
    await c.query("select set_config('request.jwt.claims', json_build_object('role','anon')::text, true)");
    await c.query('set local role anon');
  };
  try {
    if (WITH) { await c.query(fs.readFileSync(MIG, 'utf8')); console.log('  (0060 run inside the transaction)'); }
    if (OLD) {
      for (const [fn] of CLOSED) await c.query(`grant execute on function public.${fn} to public, anon, authenticated`);
      await c.query(fs.readFileSync(PRE, 'utf8'));
      await c.query(`grant execute on function public.link_member_on_signup(uuid, text, text) to public, anon, authenticated`);
      await c.query(`drop trigger if exists trg_users_email_is_signin on public.users`);
      console.log('  (CONTROL: the pre-0060 state put back inside the transaction - this run must FAIL)');
    }
    if (SAB) {
      const [what, sql] = SABOTAGES[SAB];
      if (sql) await c.query(sql); else await c.query(fs.readFileSync(PRE, 'utf8'));
      console.log('  (SABOTAGE ' + SAB + ': ' + what + ' - this run must FAIL)');
    }

    // ── 0 · the environment ────────────────────────────────────────────────
    console.log('\n── 0 · the environment ──\n');
    // Someone who signed in by EMAIL and also has a number (the server put it
    // there, 0057), so both kinds of link can be proved on one account.
    const me = (await c.query(`select u.id, u.phone, u.email as profile_email, a.email from public.users u join auth.users a on a.id = u.id
       where u.phone is not null and a.email is not null and a.email not like '%@wa.trustnet.local' order by u.id limit 1`)).rows[0];
    const owner = me && (await c.query(`select id from public.users where id <> $1 order by id limit 1`, [me.id])).rows[0];
    ck('there is an account with an email sign-in AND a number, and another account', !!me && !!owner);
    if (!me || !owner) throw new Error('no fixture accounts');
    await asUser(me.id, me.email);
    const foreign = await c.query(`update public.users set name = name where id = $1`, [owner.id]);
    ck('the role is in force: another account’s row cannot be touched', foreign.rowCount === 0,
       'rowCount ' + foreign.rowCount + ' - RLS is not on, nothing below is evidence');
    await c.query('reset role');

    // ── 1 · signed out ─────────────────────────────────────────────────────
    console.log('\n── 1 · a signed-out caller ──\n');
    await asAnon();
    for (const [fn, sql] of CLOSED) {
      const r = await denied(sql);
      ck('signed out, ' + fn + ' is refused', r.denied, r.code);
    }
    let r = await denied(`select public.link_member_on_signup('00000000-0000-0000-0000-000000000000'::uuid, null, '+15550100901')`);
    ck('signed out, link_member_on_signup is refused', r.denied, r.code);
    r = await denied(`select public.link_me()`);
    ck('signed out, link_me is refused', r.denied, r.code);
    await c.query('reset role');

    // ── 2 · signed in ──────────────────────────────────────────────────────
    console.log('\n── 2 · a signed-in caller ──\n');
    await asUser(me.id, me.email);
    for (const [fn, sql] of CLOSED) {
      const r2 = await denied(sql);
      ck('signed in, ' + fn + ' is refused', r2.denied, r2.code);
    }
    await c.query('reset role');

    // ── 3 · the server still can ───────────────────────────────────────────
    console.log('\n── 3 · the server (the WhatsApp webhook’s role) ──\n');
    await c.query('set local role service_role');
    const probe = (await c.query(`select public.record_invite_claim('probe-not-a-token', '+15550100901', null) r`)).rows[0].r;
    ck('the server can call record_invite_claim (it answers: invalid token)', probe && probe.ok === false && probe.reason === 'invalid_token', JSON.stringify(probe));
    await c.query('reset role');
    const tok = (await c.query(`select public.mint_signin_token() t`)).rows[0].t;
    await c.query('set local role service_role');
    const real = (await c.query(`select public.record_invite_claim($1, '+15550100901', null) r`, [tok])).rows[0].r;
    ck('...and a real sign-in code still records, as a sign-in', real && real.ok === true && real.kind === 'signin' && !!real.finish, JSON.stringify(real));
    await c.query('reset role');

    // ── 4 · who gets linked comes from the session ─────────────────────────
    console.log('\n── 4 · linking takes the person from the session, never from the arguments ──\n');
    // Fixtures, as the database owner: two fresh circles of ANOTHER account
    // (so no existing membership collides), one of mine.
    const mk = async (ownerId, name) => (await c.query(
      `insert into public.circles (owner_id, name, domain) values ($1, $2, 'other') returning id`, [ownerId, name])).rows[0].id;
    const addM = async (circleId, ownerId, name, method, value) => (await c.query(
      `insert into public.members (circle_id, owner_id, name, contact_method, contact_value) values ($1,$2,$3,$4,$5) returning id`,
      [circleId, ownerId, name, method, value])).rows[0].id;
    const cA = await mk(owner.id, 'probe A'), cB = await mk(owner.id, 'probe B'), cMine = await mk(me.id, 'probe mine');
    // ADDED BEFORE THEY JOINED. trg_member_identity links a new member row to
    // an account that already carries its contact, so rows added now would be
    // linked at insert and prove nothing. The gap (#11) is a row added BEFORE
    // the person had an account. Modelled exactly: hide my number and profile
    // address (as the owner of the database, which the guards allow), add the
    // rows, put both back. Holding the trigger off is refused to this role.
    await c.query(`update public.users set phone = null, email = null where id = $1`, [me.id]);
    const mPhone = await addM(cA, owner.id, 'Probe by phone', 'whatsapp', me.phone);
    const mOther = await addM(cA, owner.id, 'Probe someone else', 'whatsapp', '+15550100902');
    const mEmail = await addM(cB, owner.id, 'Probe by email', 'email', me.email.toUpperCase());
    const mVictim = await addM(cB, owner.id, 'Probe victim email', 'email', 'probe-victim@example.invalid');
    const mOwn = await addM(cMine, me.id, 'Probe me in my own circle', 'whatsapp', me.phone);
    await c.query(`update public.users set phone = $2, email = $3 where id = $1`, [me.id, me.phone, me.profile_email]);
    const ids = [mPhone, mOther, mEmail, mVictim, mOwn];
    const pre = (await c.query(`select count(*)::int n from public.members where id = any($1) and linked_user_id is not null`, [ids])).rows[0].n;
    ck('[precondition] the five probe rows start unlinked', pre === 0, pre + ' already linked');
    const notes0 = (await c.query(`select count(*)::int n from public.notifications where user_id = $1 and type = 'reciprocal'`, [me.id])).rows[0].n;
    await asUser(me.id, me.email);
    // The page passes (its own id, its email, null). A caller can pass anything.
    const call = await denied(`select public.link_member_on_signup($1::uuid, 'probe-victim@example.invalid', '+15550100902')`, [owner.id]);
    ck('a signed-in caller can still call link_member_on_signup (the page does, at sign-up)', !call.denied, call.code);
    await c.query('reset role');
    const linked = {};
    for (const row of (await c.query(`select id, linked_user_id from public.members where id = any($1)`, [ids])).rows) linked[row.id] = row.linked_user_id;
    ck('the member carrying MY number is linked to me', linked[mPhone] === me.id, linked[mPhone]);
    ck('the member carrying MY sign-in address is linked to me (any case)', linked[mEmail] === me.id, linked[mEmail]);
    ck('the number I PASSED, which is not mine, links nobody', linked[mOther] === null, linked[mOther]);
    ck('the address I PASSED, which is not mine, links nobody', linked[mVictim] === null, linked[mVictim]);
    ck('nothing is linked to the account I named in the arguments', ![mPhone, mOther, mEmail, mVictim, mOwn].some((id) => linked[id] === owner.id));
    ck('I am not linked as a member of my own circle', linked[mOwn] === null, linked[mOwn]);
    const notes1 = (await c.query(`select count(*)::int n from public.notifications where user_id = $1 and type = 'reciprocal'`, [me.id])).rows[0].n;
    ck('one "has you in their circle" notice per new link (two)', notes1 - notes0 === 2, (notes1 - notes0) + ' notices');
    await asUser(me.id, me.email);
    const again = await denied(`select public.link_me()`);
    let again2 = null;
    if (!again.denied) { await c.query('reset role'); await asUser(me.id, me.email); again2 = (await c.query(`select public.link_me() n`)).rows[0].n; }
    ck('link_me a second time links nothing more (it runs on every load)', again2 === 0, again.code + ' / ' + again2);
    await c.query('reset role');

    // ── 5 · users.email is the address you signed in with ──────────────────
    console.log('\n── 5 · users.email is the sign-in address ──\n');
    await asUser(me.id, me.email);
    r = await denied(`update public.users set email = 'probe-victim@example.invalid' where id = $1`, [me.id]);
    ck('a signed-in user CANNOT put another address on their account', r.denied, r.code);
    const same = await c.query(`update public.users set name = name, email = email where id = $1`, [me.id]);
    ck('...while saving the profile with the email unchanged still works', same.rowCount === 1);
    await c.query('reset role');
    const srv = await c.query(`update public.users set email = email where id = $1`, [me.id]);
    ck('the server (not `authenticated`) can still write it', srv.rowCount === 1);

    // ── 6 · every elevated function a signed-out caller can run is a decision ─
    console.log('\n── 6 · every elevated function a signed-out caller may run is on a list ──\n');
    const open = (await c.query(`select p.proname, p.oid::regprocedure::text sig, p.prosrc
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
         and has_function_privilege('anon', p.oid, 'execute')
         and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`)).rows;
    const stray = open.filter((f) => !SIGNED_OUT_BY_DESIGN.includes(f.proname) && !CHECKS_THE_CALLER.includes(f.proname));
    ck('no elevated function is open to a signed-out caller unless it is listed here', stray.length === 0, stray.map((f) => f.sig).join(', '));
    const code = (s) => s.split('\n').filter((l) => !/^\s*--/.test(l)).join('\n');
    const unchecked = open.filter((f) => CHECKS_THE_CALLER.includes(f.proname) && !/auth\.uid\(\)/.test(code(f.prosrc)));
    ck('each one listed as checking the caller reads auth.uid()', unchecked.length === 0, unchecked.map((f) => f.sig).join(', '));
  } catch (e) {
    ck('the run completed', false, e.message);
  } finally {
    await c.query('rollback');
    await c.end();
  }
  console.log('\n' + pass + ' of ' + (pass + fail) + ' passed' + (fail ? '  - FAILED: ' + failed.join(' | ') : ''));
  process.exit(fail ? 1 : 0);
})();
