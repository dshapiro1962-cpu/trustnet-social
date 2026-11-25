// ═══════════════════════════════════════════════════════════════════════════
// make-pitch-demo.js — the account dan demos Trustnet from (Kaedan office
// hours on Zoom, Nov 2026). The Meta reviewer's account is make-demo-account.js;
// this one is for a person on a phone, so it can be SIGNED INTO.
//
// WHAT IT BUILDS
//   "Dan Shapiro"  dshapiro1962+tn-demo-zoom@gmail.com - sign in by email; the
//                  code arrives in dan's own inbox.
//     four circles (Travel, Books & films, Food, Family) with their topics,
//     24 saved items across all of life (books, films, series, a podcast, an
//     album, food, places, things), two left unfiled for Needs filing, a list
//     "Rainy weekend with the kids", and "Where should we stay in Puglia?" with
//     six answers already in (five hotels, two people on the same one).
//   "Maya Levi"    an invented friend WITH an account. "From your circles"
//                  shows only what friends with accounts saved, so she has five
//                  things of her own, is in two of Dan's circles, and this
//                  morning asked her circle (Dan in it) for books or series for
//                  a long flight - the question Answer from Saved answers.
//
// SAME TWO RULES AS make-demo-account.js
//   NOBODY REAL IS CONTACTED. Every member's address is plus-addressed to
//   dan's own inbox (SINK), so a live Send in the demo really goes out and
//   reaches only him. No phone numbers anywhere: a number would link a member
//   to a real account, and that account's things would show on the demo.
//   EVERYTHING IS REAL; THE NOTES SAY ONLY WHAT CANNOT BE WRONG. dan, 24 Nov:
//   "every thing should be real" - in the meeting they press Google or
//   Booking, and an invented hotel answers with nothing. (make-demo-account.js
//   invents its businesses; this one no longer does.) Every hotel, restaurant,
//   cafe, bakery and wine is a real one that Booking / Google Maps find by the
//   name and town written here - the app's links are searches for exactly
//   that. The FRIENDS are invented, so their notes keep to opinion and plain
//   tips ("book ahead", "worth the splurge"): never a claim about a room or a
//   facility that someone who has stayed there could contradict.
//
// NO PICTURES: the app draws each item's kind as a tile. Covers, posters and
// hotel photographs are copyrighted.
//
// SEARCH NEEDS ONE MORE STEP. Rows written here have no search document, and
// the app builds one only when an item is OPENED (catChipHtml ->
// requestClassify -> librarian). Until each item has been opened once while
// signed in as Dan, "found by meaning" cannot find it: the Italy sheet would
// come back short.
//
// EVERY RUN IS A RESET. A rehearsal uses the demo up: Maya's question gets
// answered, Puglia hotels get saved, Needs filing gets emptied, lists get made,
// sent or deleted, items get marked visited, edited or deleted. A run puts all
// of that back as built - circles, people, saved things, the list, both
// questions, notifications - in ONE transaction (a failure changes nothing).
// What it KEEPS is the items themselves: each has a fixed id (itemId, from its
// name), is inserted only if missing, and is never deleted, so the search the
// app built for it survives every reset. Rebuilding items would lose that and
// the Italy sheet would come back short until each was opened again. Items a
// rehearsal ADDED (a pasted link) are removed if nothing else uses them.
// Run it after every rehearsal and the day before the meeting: Maya's question
// carries a 14-day answer link and its "asked today" time is set at run time.
//
//   node tools/make-pitch-demo.js            build the first time, reset after that
//   node tools/make-pitch-demo.js --reset    the same; says what it is for
//   node tools/make-pitch-demo.js --remove   take both accounts out entirely
//   node tools/make-pitch-demo.js --dry      do it, run the proofs, roll back
// ═══════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const { Client } = require(path.join(__dirname, 'node_modules', 'pg'));

const REPO = path.join(__dirname, '..');
const URL = fs.readFileSync(path.join(REPO, '.env.local'), 'utf8').match(/TRUSTNET_DB_URL\s*=\s*(.+)/)[1].trim()
  .replace(/^["']|["']$/g, '');
const REMOVE = process.argv.includes('--remove');
const DRY = process.argv.includes('--dry');       // build it and prove it, then roll back

const SINK = 'dshapiro1962@gmail.com';                       // as make-demo-account.js
const addr = (tag) => SINK.replace('@', '+' + tag + '@');
const DAN = { email: addr('tn-demo-zoom'), name: 'Dan Shapiro', avatar: 'DS', color: 'var(--circle-1)' };
const MAYA = { email: addr('tn-pitch-maya'), name: 'Maya Levi', avatar: 'ML', color: 'var(--circle-5)' };
const member = (who) => addr('tn-pitch-' + who.toLowerCase());

// ── Dan's circles. `maya: true` puts Maya (linked, she has an account) in it.
const CIRCLES = [
  { key: 'travel', name: 'Travel', domain: 'travel', color: 'var(--circle-7)',
    description: 'Trips, places to stay, things to do', people: ['Tal', 'Michal', 'Yoni', 'Shira', 'Omer', 'Lior'],
    interests: ['hotel', 'destination'] },
  { key: 'books', name: 'Books & films', domain: 'culture', color: 'var(--circle-5)',
    description: 'What to read, watch and listen to', people: ['Gil', 'Noa'], maya: true,
    interests: ['book'],
    custom: { interest: 'films & series', terms: ['film', 'series', 'tv series', 'podcast', 'album', 'documentary'] } },
  { key: 'food', name: 'Food', domain: 'dining', color: 'var(--circle-3)',
    description: 'Where to eat and drink', people: ['Ron', 'Dafna'], maya: true,
    interests: ['restaurant', 'cafe', 'bar'] },
  { key: 'family', name: 'Family', domain: 'home', color: 'var(--circle-2)',
    description: 'Kids, weekends, the house', people: ['Ayelet', 'Eitan'],
    interests: ['book', 'destination', 'cafe'] },
];

// ── Dan's saved things. circle null = Needs filing. by = which member it came from.
// cat = canonicals.primary_category (one of eight); kind = what it is, in words.
const SAVED = [
  // Travel
  { c: 'travel', name: 'Path of the Gods (Sentiero degli Dei)', kind: 'hiking trail', cat: 'travel', loc: 'Amalfi Coast, Italy', by: 'Tal', days: 20, rating: 5,
    note: 'Start early from Bomerano and finish in Positano for lunch.' },
  { c: 'travel', name: 'Beresheet by Isrotel', kind: 'hotel', cat: 'travel', loc: 'Mitzpe Ramon', by: 'Yoni', days: 34, rating: 5,
    note: 'Pay for the crater view. Worth it for a special weekend.' },
  { c: 'travel', name: 'Ein Gedi Nature Reserve', kind: 'nature reserve', cat: 'travel', loc: 'Dead Sea', days: 41, rating: 4,
    note: 'Nahal David trail. Go before nine.' },
  { c: 'travel', name: 'Osprey Farpoint 40', kind: 'travel backpack', cat: 'travel', days: 55, rating: 4,
    note: 'Carry-on size and survived three trips.' },
  // Books & films
  { c: 'books', name: 'My Brilliant Friend, Elena Ferrante', kind: 'novel', cat: 'culture', by: 'Noa', days: 9, rating: 5,
    note: 'Naples in the fifties. Read all four.' },
  { c: 'books', name: 'Demon Copperhead, Barbara Kingsolver', kind: 'novel', cat: 'culture', days: 15, rating: 5,
    note: 'Best novel I read this year.' },
  { c: 'books', name: 'Shtisel', kind: 'tv series', cat: 'culture', by: 'Gil', days: 26, rating: 5,
    note: 'Slow, funny, Jerusalem. Start with season one.' },
  { c: 'books', name: 'Call Me by Your Name', kind: 'film', cat: 'culture', days: 31, rating: 4,
    note: 'A summer in northern Italy.' },
  { c: 'books', name: 'The White Lotus, season 2', kind: 'tv series', cat: 'culture', by: 'Gil', days: 12, rating: 4,
    note: 'Sicily. The best season.' },
  { c: 'books', name: 'The Rest Is History', kind: 'podcast', cat: 'culture', days: 18, rating: 4,
    note: 'Two historians. Perfect for long drives.' },
  { c: 'books', name: 'Kind of Blue, Miles Davis', kind: 'album', cat: 'culture', days: 60, rating: 5,
    note: 'The Sunday morning record.' },
  // Food
  { c: 'food', name: 'Salumeria Roscioli', kind: 'restaurant', cat: 'dining', loc: 'Rome, Italy', by: 'Dafna', days: 7, rating: 5,
    note: 'Book ahead. The carbonara and the burrata.' },
  { c: 'food', name: 'Abu Hassan', kind: 'hummus', cat: 'dining', loc: 'Jaffa', by: 'Ron', days: 22, rating: 5,
    note: 'Go before noon, it sells out.' },
  { c: 'food', name: 'Port Said', kind: 'restaurant', cat: 'dining', loc: 'Tel Aviv', days: 29, rating: 4,
    note: 'Loud, great vegetables. Sit outside.' },
  { c: 'food', name: 'Essentials of Classic Italian Cooking, Marcella Hazan', kind: 'cookbook', cat: 'culture', days: 44, rating: 5,
    note: 'The tomato sauce with butter and onion.' },
  { c: 'food', name: 'Recanati Wild Carignan', kind: 'wine', cat: 'dining', days: 37, rating: 4,
    note: 'For a dinner you want to remember.' },
  // Family
  { c: 'family', name: 'The Gruffalo, Julia Donaldson', kind: "children's book", cat: 'culture', days: 50, rating: 5,
    note: 'Ages two to five. We know it by heart.' },
  { c: 'family', name: 'Paddington 2', kind: 'film', cat: 'culture', by: 'Ayelet', days: 24, rating: 5,
    note: 'The whole family laughed.' },
  { c: 'family', name: 'Madatech', kind: 'science museum', cat: 'culture', loc: 'Haifa', by: 'Eitan', days: 33, rating: 4,
    note: 'Half a day. The outdoor part for little ones.' },
  { c: 'family', name: 'Tel Aviv Museum of Art', kind: 'museum', cat: 'culture', loc: 'Tel Aviv', days: 47, rating: 4,
    note: 'The rainy Saturday plan.' },
  { c: 'family', name: 'Benedict', kind: 'breakfast cafe', cat: 'dining', loc: 'Tel Aviv', days: 16, rating: 4,
    note: 'Breakfast all day. The kids love it.' },
  { c: 'family', name: 'Moovit', kind: 'app', cat: 'other', days: 70, rating: 4,
    note: 'Best for buses and trains here.' },
  // Needs filing: saved with no circle
  { c: null, name: 'Bialetti Moka Express', kind: 'coffee maker', cat: 'home', days: 3, rating: 5,
    note: 'Six-cup. Lasts forever.' },
  { c: null, name: 'Past Lives', kind: 'film', cat: 'culture', days: 2, rating: 5,
    note: 'Quiet and devastating. Watch it with someone.' },
];

const LIST = { title: 'Rainy weekend with the kids', description: 'For the next grey Saturday.',
  items: ['The Gruffalo, Julia Donaldson', 'Paddington 2', 'Madatech', 'Tel Aviv Museum of Art', 'Benedict'] };

// Dan asked Travel yesterday; six answers are in, five hotels in five towns, so
// the sheet and the Italy list do not look thin once a few are saved. None is
// saved - they are saved live, from the answer sheet. Every hotel is real and
// listed on Booking (checked 24 Nov); each friend answered alone, so no note
// may refer to another friend's answer.
const ASKED = { circle: 'travel', text: 'Where should we stay in Puglia?', hoursAgo: 26, answers: [
  { by: 'Tal', name: 'Masseria Morrone', loc: 'Ostuni, Italy', hours: 23,
    note: 'Our favourite place in Puglia. Stay at least three nights.' },
  { by: 'Michal', name: 'Borgo Egnazia', loc: 'Savelletri di Fasano, Italy', hours: 20,
    note: 'A splurge, but worth it for a special trip.' },
  { by: 'Yoni', name: 'Masseria Morrone', loc: 'Ostuni, Italy', hours: 8,
    note: 'We stayed there twice. Book early for the summer.' },
  { by: 'Shira', name: 'Le Alcove Luxury Hotel nei Trulli', loc: 'Alberobello, Italy', hours: 17,
    note: 'Sleeping in a trullo is the whole point. Two nights is enough.' },
  { by: 'Omer', name: 'Grotta Palazzese', loc: 'Polignano a Mare, Italy', hours: 12,
    note: 'Right on the cliffs. Swim at Lama Monachile early, before the crowds.' },
  { by: 'Lior', name: 'La Fiermontina', loc: 'Lecce, Italy', hours: 3,
    note: 'Lecce old town at night is magic, and it is an easy base for the Salento beaches.' },
] };

// Maya's own things, filed in her circle and shared, so they reach Dan's Home.
const MAYA_SAVED = [
  { name: 'Cafelix', kind: 'cafe', cat: 'dining', loc: 'Tel Aviv', hours: 30, note: 'Great coffee. I work from there most mornings.' },
  { name: 'Abulafia', kind: 'bakery', cat: 'dining', loc: 'Jaffa', hours: 54, note: "Za'atar pita straight from the oven." },
  { name: 'The Seven Moons of Maali Almeida, Shehan Karunatilaka', kind: 'novel', cat: 'culture', hours: 80, note: 'Funny and furious. Won the Booker.' },
  { name: 'Lessons in Chemistry', kind: 'tv series', cat: 'culture', hours: 100, note: 'Better than the book, and I loved the book.' },
  { name: 'HaKosem', kind: 'restaurant', cat: 'dining', loc: 'Tel Aviv', hours: 130, note: 'The falafel, with extra tahini.' },
];
const MAYA_ASKS = { text: 'Any good books or series for a long flight?', hoursAgo: 2 };

const log = (s) => console.log(s);

// A fixed id per item, from its name: the same on every run, so a reset finds
// the item it made before - and the search document the app built for it.
const itemId = (key) => {
  const h = require('crypto').createHash('md5').update('trustnet-pitch-demo/' + key).digest('hex');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20, 32);
};
const KEEP = [].concat(
  SAVED.map((x) => itemId('dan/' + x.name)),
  ASKED.answers.map((a) => itemId('answer/' + a.name)),
  MAYA_SAVED.map((x) => itemId('maya/' + x.name)));

async function account(c, who) {
  let id = (await c.query('select id from auth.users where email = $1', [who.email])).rows[0]?.id;
  if (!id && !REMOVE) {
    // Shaped like the rows GoTrue itself makes (make-demo-account.js, 26 Sep):
    // the four token columns '' not NULL, or getUserById fails as "not found".
    // A password nobody sees: email sign-in is the only door.
    id = (await c.query(
      "insert into auth.users (instance_id, id, aud, role, email, encrypted_password, " +
      "email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, " +
      "confirmation_token, recovery_token, email_change_token_new, email_change) " +
      "values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', " +
      "'authenticated', $1, extensions.crypt(encode(extensions.gen_random_bytes(32),'hex'), " +
      "extensions.gen_salt('bf')), now(), now(), now(), " +
      "'{\"provider\":\"email\",\"providers\":[\"email\"]}'::jsonb, $2::jsonb, '', '', '', '') returning id",
      [who.email, JSON.stringify({ name: who.name, pitch_demo: true })])).rows[0].id;
    log('  created account     ' + who.name);
  } else if (id) {
    log('  found account       ' + who.name);
  }
  if (id && !REMOVE) {
    // THE IDENTITY ROW. 11 of 12 email accounts have one; the one without is
    // the hand-made reviewer demo, which nobody ever signs into. GoTrue writes
    // this for every email sign-up; without it an email sign-in may not work.
    await c.query(
      "insert into auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at) " +
      "select gen_random_uuid(), $1::text, $1::uuid, jsonb_build_object('sub', $1::text, 'email', $2::text, " +
      "'email_verified', true, 'phone_verified', false), 'email', now(), now() " +
      "where not exists (select 1 from auth.identities where user_id = $1::uuid and provider = 'email')",
      [id, who.email]);
    await c.query(
      "insert into public.users (id, name, avatar, avatar_color, email, bio, location) " +
      "values ($1, $2, $3, $4, $5, '', 'Tel Aviv') " +
      "on conflict (id) do update set name = excluded.name, avatar = excluded.avatar, " +
      "avatar_color = excluded.avatar_color, email = excluded.email",
      [id, who.name, who.avatar, who.color, who.email]);
  }
  return id;
}

async function wipe(c, ids) {
  // Everything the two accounts own, children first. Nothing anyone else owns.
  await c.query('delete from public.notifications where user_id = any($1)', [ids]);
  await c.query('delete from public.suggestions where user_id = any($1)', [ids]);
  await c.query('delete from public.collection_items where collection_id in (select id from public.collections where owner_id = any($1))', [ids]);
  await c.query('delete from public.collections where owner_id = any($1)', [ids]);
  await c.query('delete from public.query_responses where query_id in (select id from public.queries where sent_by = any($1))', [ids]);
  await c.query('delete from public.queries where sent_by = any($1)', [ids]);
  await c.query('delete from public.recommendations where owner_id = any($1)', [ids]);
  await c.query('delete from public.circle_interests where owner_id = any($1)', [ids]);
  await c.query('delete from public.members where owner_id = any($1)', [ids]);
  await c.query('delete from public.circles where owner_id = any($1)', [ids]);
  await c.query('delete from public.category_corrections where corrected_by = any($1)', [ids]);
  // Items a rehearsal added, unless something else now points at one. The
  // demo's own items (KEEP) stay, with their search documents.
  const gone = await c.query(
    'delete from public.canonicals k where k.created_by = any($1) and not (k.id = any($2::uuid[])) ' +
    'and not exists (select 1 from public.recommendations r where r.canonical_id = k.id) ' +
    'and not exists (select 1 from public.query_responses q where q.canonical_id = k.id) ' +
    'and not exists (select 1 from public.suggestions s where s.canonical_id = k.id) ' +
    'and not exists (select 1 from public.category_corrections x where x.canonical_id = k.id) ' +
    'and not exists (select 1 from public.canonical_fold_queue f where f.head_id = k.id or f.candidate_id = k.id) ' +
    'and not exists (select 1 from public.canonicals m where m.merged_into = k.id)', [ids, KEEP]);
  log('  cleared the previous demo (' + gone.rowCount + ' added items removed; the demo\'s own items kept)');
}

(async () => {
  const c = new Client({ connectionString: URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 20000 });
  await c.connect();
  await c.query('begin');
  try {
    const dan = await account(c, DAN);
    const maya = await account(c, MAYA);
    const ids = [dan, maya].filter(Boolean);
    if (ids.length) await wipe(c, ids);

    if (REMOVE) {
      await c.query('update public.members set linked_user_id = null where linked_user_id = any($1)', [ids]);
      await c.query('delete from public.users where id = any($1)', [ids]);
      await c.query('delete from auth.identities where user_id = any($1)', [ids]);
      await c.query('delete from auth.users where id = any($1)', [ids]);
      await c.query('commit');
      log('  removed both demo accounts');
      await c.end();
      return;
    }

    const ago = (h) => "now() - interval '" + Number(h) + " hours'";
    // Inserted only if missing: an item kept from an earlier run is left as the
    // app left it (its search document, and the name the app tidied).
    const canonical = async (owner, x, key) => {
      const id = itemId(key);
      await c.query(
        'insert into public.canonicals (id, type, name, category, location, kind, primary_category, created_by, description) ' +
        "values ($1, 'place', $2, $3, $4, $5, $3, $6, $7) on conflict (id) do nothing",
        [id, x.name, x.cat, x.loc || null, x.kind, owner, (x.note || '').slice(0, 160)]);
      return id;
    };

    // ── Maya first: her account must exist before Dan's circles name her, so
    // trg_member_identity links those member rows to her by address.
    const mayaCircle = (await c.query(
      "insert into public.circles (owner_id, name, domain, description, color, location) " +
      "values ($1, 'Friends', 'other', 'People I ask about everything', 'var(--circle-4)', 'Tel Aviv') returning id",
      [maya])).rows[0].id;
    const mayaSeesDan = (await c.query(
      "insert into public.members (circle_id, owner_id, name, avatar, avatar_color, contact_method, contact_value, response_rate) " +
      "values ($1, $2, 'Dan', 'D', 'var(--circle-1)', 'email', $3, 'high') returning id, linked_user_id",
      [mayaCircle, maya, DAN.email])).rows[0];
    for (const x of MAYA_SAVED) {
      const k = await canonical(maya, x, 'maya/' + x.name);
      await c.query(
        'insert into public.recommendations (canonical_id, circle_id, owner_id, note, rating, status, shared_to_network, created_at, rec_date) ' +
        "values ($1, $2, $3, $4, 5, 'saved', true, " + ago(x.hours) + ', (' + ago(x.hours) + ')::date)',
        [k, mayaCircle, maya, x.note]);
    }
    log('  Maya: 1 circle, ' + MAYA_SAVED.length + ' things saved and shared');

    // ── Dan's circles, people and interests
    const circleId = {}, memberId = {};
    for (const ci of CIRCLES) {
      const id = (await c.query(
        'insert into public.circles (owner_id, name, domain, description, color, location) values ($1,$2,$3,$4,$5,$6) returning id',
        [dan, ci.name, ci.domain, ci.description, ci.color, 'Tel Aviv'])).rows[0].id;
      circleId[ci.key] = id;
      const people = ci.people.map((p) => ({ name: p, email: member(p) }));
      if (ci.maya) people.push({ name: 'Maya Levi', email: MAYA.email });
      let slot = 2;
      for (const p of people) {
        memberId[ci.key + ':' + p.name] = (await c.query(
          'insert into public.members (circle_id, owner_id, name, avatar, avatar_color, contact_method, contact_value, trust_basis, response_rate) ' +
          "values ($1, $2, $3, $4, $5, 'email', $6, $7, 'high') returning id",
          [id, dan, p.name, p.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase(),
           'var(--circle-' + (slot++ % 8 + 1) + ')', p.email,
           p.email === MAYA.email ? '' : 'Demo member. Messages reach dan and nobody else.'])).rows[0].id;
      }
      for (const it of ci.interests) {
        await c.query("insert into public.circle_interests (circle_id, owner_id, interest, source) values ($1, $2, $3, 'confirmed')", [id, dan, it]);
      }
      if (ci.custom) {
        await c.query("insert into public.circle_interests (circle_id, owner_id, interest, source, is_custom, terms) values ($1, $2, $3, 'confirmed', true, $4)",
          [id, dan, ci.custom.interest, ci.custom.terms]);
      }
      log('  circle  ' + ci.name.padEnd(14) + people.length + ' people' + (ci.maya ? ' (Maya among them)' : ''));
    }

    // ── Dan's saved things
    const recId = {};
    for (const x of SAVED) {
      const k = await canonical(dan, x, 'dan/' + x.name);
      recId[x.name] = (await c.query(
        'insert into public.recommendations (canonical_id, circle_id, owner_id, recommended_by_member_id, note, rating, status, created_at, rec_date) ' +
        "values ($1, $2, $3, $4, $5, $6, 'saved', " + ago(x.days * 24) + ', (' + ago(x.days * 24) + ')::date) returning id',
        [k, x.c ? circleId[x.c] : null, dan, x.by ? memberId[x.c + ':' + x.by] : null, x.note, x.rating || null])).rows[0].id;
    }
    log('  saved   ' + SAVED.length + ' things (' + SAVED.filter((x) => !x.c).length + ' waiting in Needs filing)');

    // ── the list
    const token = require('crypto').randomUUID().replace(/-/g, '').slice(0, 12);   // as sheetToCollection
    const colId = (await c.query('insert into public.collections (owner_id, token, title, description) values ($1,$2,$3,$4) returning id',
      [dan, token, LIST.title, LIST.description])).rows[0].id;
    for (let i = 0; i < LIST.items.length; i++) {
      await c.query('insert into public.collection_items (collection_id, rec_id, position) values ($1,$2,$3)', [colId, recId[LIST.items[i]], i]);
    }
    log('  list    "' + LIST.title + '", ' + LIST.items.length + ' things');

    // ── the question Dan asked, with its answers in
    const qid = (await c.query(
      "insert into public.queries (circle_id, sent_by, text, degree, status, sent_at, created_at) values ($1,$2,$3,1,'sent'," + ago(ASKED.hoursAgo) + ',' + ago(ASKED.hoursAgo) + ') returning id',
      [circleId[ASKED.circle], dan, ASKED.text])).rows[0].id;
    const answerCan = {};
    for (const a of ASKED.answers) {
      if (!answerCan[a.name]) answerCan[a.name] = await canonical(dan, { name: a.name, kind: 'hotel', cat: 'travel', loc: a.loc, note: a.note }, 'answer/' + a.name);
      await c.query(
        'insert into public.query_responses (query_id, member_id, canonical_id, rec_name, rec_note, rec_location, response_token, ' +
        "token_used, responded_at, send_status) values ($1,$2,$3,$4,$5,$6,$7,true," + ago(a.hours) + ",'responded')",
        [qid, memberId[ASKED.circle + ':' + a.by], answerCan[a.name], a.name, a.note, a.loc, require('crypto').randomUUID()]);
    }
    log('  asked   "' + ASKED.text + '" - ' + ASKED.answers.length + ' answers in');

    // ── Maya's question to her circle, Dan in it: what send-query writes for a
    // member with an account - the answer row, then the in-app doorway.
    const mq = (await c.query(
      "insert into public.queries (circle_id, sent_by, text, degree, status, sent_at, created_at) values ($1,$2,$3,1,'sent'," + ago(MAYA_ASKS.hoursAgo) + ',' + ago(MAYA_ASKS.hoursAgo) + ') returning id',
      [mayaCircle, maya, MAYA_ASKS.text])).rows[0].id;
    const t = require('crypto').randomUUID();
    await c.query(
      "insert into public.query_responses (query_id, member_id, response_token, degree, send_status, token_expires_at) values ($1,$2,$3,1,'sent', now() + interval '14 days')",
      [mq, mayaSeesDan.id, t]);
    await c.query(
      "insert into public.notifications (user_id, type, title, body, query_id, response_token, circle_id, actor_name, created_at) " +
      "values ($1, 'query', $2, $3, $4, $5, $6, $7, " + ago(MAYA_ASKS.hoursAgo) + ')',
      [dan, MAYA.name + ' is asking their Friends circle', MAYA_ASKS.text, mq, t, mayaCircle, MAYA.name]);
    log('  Maya asks Dan: "' + MAYA_ASKS.text + '" (answerable for 14 days)');

    // ── proofs, before committing anything
    const linked = (await c.query('select count(*)::int n from public.members where owner_id = $1 and linked_user_id = $2', [dan, maya])).rows[0].n;
    if (linked !== 2) throw new Error('Maya should be linked in 2 of Dan\'s circles, found ' + linked);
    if (mayaSeesDan.linked_user_id !== dan) throw new Error('Maya\'s member row for Dan is not linked to Dan');
    const real = (await c.query("select count(*)::int n from public.members where owner_id = $1 and (contact_method <> 'email' or contact_value not like $2)",
      [dan, SINK.split('@')[0] + '+%@' + SINK.split('@')[1]])).rows[0].n;
    if (real !== 0) throw new Error(real + ' of Dan\'s members would reach someone other than dan');
    // "From your circles" is network_feed(), which reads auth.uid(): ask it AS
    // Dan, the way the app does. Each of Maya's five must pass his circle's
    // topic (the tv series through the custom "films & series" terms).
    await c.query('set local role authenticated');
    await c.query("select set_config('request.jwt.claims', json_build_object('sub', $1::text, 'role', 'authenticated')::text, true)", [dan]);
    const feed = (await c.query('select can_name from public.network_feed()')).rows.map((r) => r.can_name);
    await c.query('reset role');
    const missing = MAYA_SAVED.map((x) => x.name).filter((n) => feed.indexOf(n) < 0);
    if (missing.length) throw new Error('From your circles would not show: ' + missing.join(', '));
    log('  proved  Home shows Maya\'s ' + feed.length + ' things under From your circles');
    const docs = (await c.query('select count(*)::int n from public.canonicals where id = any($1::uuid[]) and search_doc is not null and embedding is not null',
      [SAVED.map((x) => itemId('dan/' + x.name))])).rows[0].n;
    log('  search  ' + docs + ' of Dan\'s ' + SAVED.length + ' saved things can be found by meaning');
    // The hotels are saved LIVE in the demo, then searched for at once ("Italy").
    // Saving from the answer sheet reuses the answer's own item (a kept id), so
    // a search document built in a rehearsal survives every reset.
    const hotelIds = [...new Set(ASKED.answers.map((a) => itemId('answer/' + a.name)))];
    const hotelDocs = (await c.query('select count(*)::int n from public.canonicals where id = any($1::uuid[]) and search_doc is not null and embedding is not null',
      [hotelIds])).rows[0].n;
    log('  search  ' + hotelDocs + ' of the ' + hotelIds.length + ' Puglia hotels will be found the moment they are saved');

    await c.query(DRY ? 'rollback' : 'commit');
    if (DRY) log('\n  DRY RUN: built, proved, and rolled back - nothing changed');
    log('\n  ─────────────────────────────────────────────────────────────');
    log('  sign in as   ' + DAN.email + '   (the code comes to dan\'s inbox)');
    log('  every send   reaches ' + SINK + ', plus-addressed - nobody else');
    if (docs < SAVED.length) {
      log('  NEXT         open each saved item once while signed in as Dan, so the');
      log('               app builds its search; until then the Italy sheet is short');
    } else if (hotelDocs < hotelIds.length) {
      log('  NEXT         save each Puglia hotel from the answer sheet and open it once,');
      log('               then reset again: a hotel saved in the demo is found at once');
    } else {
      log('  ready        reset as built; search intact');
    }
    log('  ─────────────────────────────────────────────────────────────');
  } catch (e) {
    await c.query('rollback');
    console.error('\nFAILED, nothing changed: ' + e.message + '\n');
    process.exitCode = 1;
  } finally {
    await c.end().catch(() => {});
  }
})();
