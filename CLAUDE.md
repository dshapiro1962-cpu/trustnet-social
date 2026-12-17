# Trustnet

A private trusted recommendation network. Members ask their circles for
recommendations, keep what they answer, and see what people they trust have
saved.

Live at trustnetsocial.com. Postgres on Supabase, project
`kgsdtfrcyjrxeyqqxoic`. The whole client is one file: `web/index.html`.

---

## Start here

Read `docs/HANDOVER-2026-10-07.md` first — the WhatsApp reply's link that sent
people round in a loop (v0.99.9 / 0056), the webhook now checking Meta's
signature, the answer-page rewrite (respond r2.6), WhatsApp sign-in opening the
right account (0057), the sign-in moved into a cookie so the home-screen
icon stays signed in (v0.99.11), personal invitation links (0059 / v0.99.12),
and what is still open. Then
`docs/HANDOVER-2026-09-27.md` — six days, four migrations
(0051–0054), the sign-in rebuild, the film, one phone normaliser on each side,
three legal pages, and the Meta connector that was submitted on 27 Sep. Then
`docs/HANDOVER-2026-09-21.md` — v0.96.0, the sheet moved out of "my
questions" and into the Library — then `docs/HANDOVER-2026-09-19.md`, the
v0.95.0 redesign and what it did not finish, then
`docs/HANDOVER-2026-09-14.md`, which records everything
up to v0.94.1: what is live, what was fixed, and what is still open. `HANDOVER-2026-09-09.md` carries a
banner naming its three corrections. The three earlier handovers
(`HANDOVER-2026-08-25.md`, `HANDOVER-2026-08-24-evening.md`,
`HANDOVER-2026-08-24.md`) are superseded and each carries a banner saying what
in it is wrong — read them for the testing doctrine and the record of wrong
calls, not for the current state.

**You CAN deploy edge functions. You cannot deploy Netlify.** Corrected 13 Sep
2026 — this file said both were blocked, which cost a session the ability to
finish its own work.

- `supabase functions deploy <fn> --project-ref kgsdtfrcyjrxeyqqxoic` **works**.
  Add `--no-verify-jwt` for anything respond.html calls. Verify it afterwards
  with `supabase functions download` and diff against git; the success message
  is not evidence.
- `netlify deploy` is refused by the permission classifier. `netlify sites:list`
  is allowed. Push instead and let Netlify build from `origin/main` — it lands
  in about 25 seconds.
- **A push that touches `supabase/functions/` deploys EVERY function** through
  `.github/workflows/deploy-functions.yml`. It runs (6, 7 and 10 Oct), in two
  to five minutes, alphabetically. So a migration a function depends on must
  be applied BEFORE that push. `gh` is still not installed; watch
  `supabase functions list` and compare `updated_at` to the push time — a
  version number from an earlier deploy fooled one check on 10 Oct.
  **The workflow's CLI is PINNED to 2.109.0** (8 Nov). It said `latest`, and
  CLI v3.0.0 (2 Nov) refuses an unattended deploy without `--yes` and removed
  `--project-ref`: the push of 8 Nov deployed NOTHING, and the run's only
  public line was "exit code 1" (step logs need a sign-in). If it fails again,
  deploy the changed function by hand - `supabase functions deploy <fn>
  --project-ref kgsdtfrcyjrxeyqqxoic --use-api` (plus `--no-verify-jwt` for
  the functions `config.toml` lists) - then `supabase functions download` it
  and diff against git. **First exercised 16 Nov 08:03 UTC: all 23 functions
  redeployed in about 70 seconds, `suggest-sweep` downloaded back identical to
  git.** Moving to v3 is a deliberate change: its flags first,
  then the pin.
- **Workflow results ARE readable without `gh`**: the repo is public, so
  `curl https://api.github.com/repos/dshapiro1962-cpu/trustnet-social/actions/workflows/e2e.yml/runs`
  lists runs with no sign-in, and `.../check-runs/<job id>/annotations` gives
  the failure. A push touching `web/**` or `e2e/**` runs the public E2E spec
  against the live site; when it fails, the only other signal is a mail on
  dan's phone. Check it after such a push. On 10 Oct respond r2.6 broke it by
  changing the stamp's shape (`a0cc563` fixed the spec); on 15 Oct v0.99.15
  broke it by changing the sign-in screen it describes. **Run it BEFORE such
  a push**, and run it the way CI does — `cd e2e`, then
  `CI=1 BASE_URL=https://trustnetsocial.com npx playwright test --project=public`
  (point BASE_URL at a local server to test unpushed pages). WITHOUT `CI=1`
  its global setup signs in for real and emails a code to dan's test account,
  then waits for it to be typed.

Never end a piece of work with a deploy block as though the change were live.
And when a client change
writes a NEW COLUMN, the migration must be applied BEFORE the push: Netlify
deploys within a minute, and the window between would fail every save.

**All data in the app is test data.** dan, 24 Aug: it "has no real value... what
we need is for the app to work properly from now on so we can release it for
beta". Do not spend time correcting rows. If a row is wrong, fix what produced
it and leave the row.

**Three identity triggers are dropped on purpose.** They are on `canonicals`.
Do not arm them. `trg_member_identity` on `members` is a different thing, it IS
armed, and it must stay armed: it gives every member row its `person_id`, which
is what `members_person_circle_uniq` and migration 0051 both stand on. Reading
this line as covering members cost a session an hour on 21 Sep. Identity is
no longer *blocked* — nothing is rewriting canonicals underneath it — but Tier 1
still folds on normalised name alone, and the whole live problem is five
collision groups. Not what beta needs.

---

## How dan works, and why

**Analysis before build. Attack your own analysis. Wait for the go.**
Propose, argue against your own proposal, then stop. Do not start writing until
dan says go.

**Test the deliverable. Negative-test every guard.**
A guard that passes when its mechanism is removed is not a guard. Every suite
here opens with a CONTROL section that must FAIL on the unfixed code — if the
control passes, the suite is measuring nothing. `simulation_suite/neuter-tests.sh`
is the pattern: disable each mechanism in turn, require a failure.

**No patching when the structure is wrong.**
If the fix needs an exception that would never fire, or a column that carries a
meaning the product does not have, stop and say so.

**Every command in full. Literal paths. Complete sequences.**
dan runs Windows PowerShell. Never assume a working directory. SQL goes in the
Supabase SQL editor, never in PowerShell.

**Read the running state before naming a cause.**
Five times in the 23–24 Aug session a cause was asserted and then disproved by
executing. The pattern was reasoning from the schema instead of asking what the
system was doing. The clearest case: four elaborate explanations for a missing
library item, when two console lines showed nothing was broken at all.

---

## Client rules · web/index.html

Hard constraints, learned from breakages:

- No template literals in render functions
- No inline `onclick` handlers — event delegation with `data-action` attributes
- No external CSS or font imports
- Hardcoded fallback colours for all critical layout CSS
- `node --check` on the extracted script before every commit
- **Every colour and font comes from THE THEME** (v0.100.0): the block between
  `THEME:START` and `THEME:END` at the top of the `<style>` in `web/index.html`.
  Never write a colour anywhere else, in CSS or in a render function: use a
  token, or add one to BOTH the day and the night half. Names say what a
  colour is FOR (`--accent`, `--muted`), never what it looks like. To change
  the look: edit the block, `node tools/sync-theme.js` (copies it into the
  seven other pages, their browser-bar tags and the manifest, and sets every
  plain fallback colour beside a `var()` to that token's day value), and
  `node tools/make-icons.js` if `--band` changed. `theme-sim.js` fails on a
  colour written outside it. A stored circle or person colour is read through
  `tnColour()`, and new rows store a slot (`var(--circle-3)`), not a colour
- Bump `APP_VERSION` on every client change; it renders on Home and is how dan
  confirms a deploy landed
- **supabase-js is pinned to ONE EXACT version** on every page that loads it
  (index, connect, confirm: `@2.119.0` since v0.104.1). Never `@2`: that is
  "the newest 2.x", and 2.119.0 changed sign-out the day it was released
  (4 Nov), with no change of ours. To upgrade, change the number on all
  three and run `signout-sim.js` and `session-cookie-sim.js`.
  **The server functions load the SAME exact version** (16 Nov): every
  esm.sh / jsr: reference under `supabase/functions/` and the `deno.json`
  import map. Upgrade pages and server together; `functions-pin-sim.js`
  fails if they differ or anything says `@2`

Extract and check the script:

```powershell
cd C:\dev\trustnet-repo
python -c "import re;s=open('web/index.html',encoding='utf-8').read();b=max(re.findall(r'<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)</script>',s),key=len);open('app_extracted.js','w',encoding='utf-8').write(b)"
node --check app_extracted.js
Remove-Item app_extracted.js
```

---

## Before shipping to anyone

`docs/BETA-SMOKE-TEST.md` walks the whole product in one sequence, in the order
a real person meets it — the answer loop, the enricher, search, suggestions,
categories, and the two-device save-path stress test. Each step says what it
proves and what failure looks like. About 25 minutes, two accounts.

Run it after any change that touches saving, enrichment or the sweep. The parts
it cannot cover are named at the bottom of the file rather than left implied.

---

## Migrations

The Supabase SQL editor sends **each statement on its own connection**. There is
no shared transaction.

- Number every statement. Run them one at a time.
- Every statement idempotent, so a stop halfway leaves a complete state.
- No `begin`/`commit` — they imply atomicity you do not have.
- `create or replace trigger`, never `drop` then `create`: stopping between them
  leaves the trigger disarmed.
- Verify with `simulation_suite/sql-editor-runner.sh` before handing it over.
  That needs the container's Postgres. On dan's machine instead: run every
  statement against the REAL database in one transaction that is ROLLED BACK,
  EXECUTE any function the migration changes, and check what it returns.
- **Apply it yourself**: `node tools/apply-migration.js migrations/00NN_x.sql
  --dry`, then without `--dry`. It sends each statement on its own connection,
  like the editor, and is pre-approved in `.claude/settings.json`. dan, 7 Oct:
  "you have access to supabase you dont need me". An ad-hoc script writing to
  production is refused by the permission classifier; this tool is not. Read
  the live state back afterwards.

---

## Testing

**A simulator that cannot fail the way production fails is not evidence.**

`simulation_suite/identity_guards.sql` has 27 guards and ran as `postgres` with
RLS off. It could not catch the fault that broke saving the moment triggers were
armed. `rls-sim.js` (dropped after v0.65.0) mocked `upsert` as `{error:null}`
and would have passed while one save rewrote 95 rows.

Use these instead:

- `simulation_suite/full_setup.sql` — Supabase's role layout, default privileges
  on future tables, RLS enabled. The only faithful environment.
- `simulation_suite/rls_identity_guards.sh` — RLS on, non-superuser, triggers armed
- `simulation_suite/save-scope-sim.js` — asserts the payload ROW COUNT
- `simulation_suite/neuter-tests.sh` — nine sabotages, each must break a guard

Added 24 Aug. Every one has a CONTROL that must FAIL (`--old`, exit 1):

- `save-scope-recs-sim.js` — asserts EQUALITY WITH THE CALLER'S LIST, not a row
  count: `handleDeleteCircle` legitimately writes many rows, and a count-based
  assertion would both forbid that and pass while writing the wrong rows
- `enrich-anchor-sim.js` — runs **the real body of `enrichOne`**
- `search-namenet-sim.js` — runs **the real fallback block** of `search-library`
- `circle-interest-seed-sim.js` — runs **the real seeding function**
- `suggestion-filing-sim.js` — runs **the real modal and filing function**
- `personal-category-sim.js` — runs **the real category helpers**
- `unchecked-writes-sim.js` — source structure only, and says so in its header;
  there is no Deno or TypeScript runtime on dan's machine (true when written;
  since Node 24, `module.stripTypeScriptTypes` runs a real `.ts` file in a vm —
  `webhook-signature-sim.js` does, and this one could)

Added 25–26 Aug, same rule:

- `inbox-state-sim.js` — runs **the real save path**, asserting the RPC result
- `item-facts-sim.js` — runs **the real `canonFacts` / `itemFactsText`**
- `field-contract-sim.js` — the contract, checked against every reader
- `circle-place-sim.js` — runs **the real `placeFits` lifted from the sweep**
- `beta-strip-sim.js` — executes the wiring; position asserted structurally

Added 21 Sep, same rule:

- `library-sheet-sim.js` — runs **the real item normaliser** of
  `receive-response` and **the real audience filter** of `send-collection` in a
  vm, and RENDERS AND USES the three sheet screens in Chrome at 390px
- `join-adopts-sim.js` — the REAL join functions against the REAL database,
  rolled back; proves the constraint and the trigger are there before it claims
  anything, and its control restores the pre-0051 path from the 0025 migration
- `invite-words-sim.js` — lifts the REAL invite-message builders out of the page
  and executes them, then reads the message a person actually receives

Added 7–10 Oct:

- `join-link-sim.js` — the WhatsApp reply's link must get a person in wherever
  it opens (v0.99.9 / 0056). Runs the REAL app in two Playwright browsers with
  SEPARATE STORAGE — the waiting page, and wherever WhatsApp opens the link —
  against a server model whose section 0 checks the model against the source
  before anything runs. Baseline `index.pre-v0.99.9.html` + `fn-pre-0056/`;
  the control reproduces phone …4488 exactly: 2 messages, 2 sign-ins, a link
  landing on a silent Sign in. Its first live run reported "signed in" while
  the loading screen still covered the page — `#app` is visible from the
  start. **A SCREEN CHECK MUST WAIT FOR THE LOADING SCREEN AND REQUIRE A REAL
  SESSION**
- `webhook-signature-sim.js` — the webhook acts only on messages Meta signed.
  **IT RUNS THE REAL TYPESCRIPT FILE**: Node 24 has
  `module.stripTypeScriptTypes`, so the whole of `whatsapp-webhook/index.ts`
  runs in a vm with the database and fetch as recorders. Its first run caught a
  duplicate `const raw` in the fix that would have stopped the webhook from
  starting — which no structural check could have seen. Baseline
  `fn-pre-signature/`; three sabotages each break it
- `respond-words-sim.js` — the answer page's thank-you screen (respond r2.6),
  RENDERED in Chrome at 390px, and the privacy promise held to the code in both
  directions. Baselines `respond.pre-r2.6.html`, `privacy.pre-2026-10-07.html`,
  `support.pre-2026-10-07.html`; control fails 21
- `invite-code-sim.js` — a join is keyed on a code of its own, never the
  circle's shared invite token (0058). The REAL `complete-join` in a vm (five
  cases, including the reply's link after the page spent the code), the REAL
  database as `anon`, rolled back (the shared token records and reveals
  nothing; a plain sign-in still records), and the REAL app in Chrome pressing
  the invite button. Baseline `fn-pre-0058/` + `index.pre-v0.99.10.html`
  fails 7 and prints WhatsApp opening with the shared token
- `session-cookie-sim.js` — the sign-in lives in a cookie (v0.99.11), so the
  home-screen icon opens signed in. Models the icon EXACTLY as dan's iPhone
  showed it: a second browser given the first one's cookies and none of its
  saved data. Runs the real index, respond, connect and confirm, and checks
  the five copies of the TN SESSION STORE are one text. Baseline
  `pre-cookie-session/`; five sabotages, each caught
- `personal-invite-sim.js` — the invited person's three steps (0059 /
  v0.99.12). The REAL `redeem-invite` in a vm with three safeguards
  sabotaged in turn, the REAL database rolled back, and the REAL app in
  Chrome on four paths. Baseline `index.pre-v0.99.12.html`. Its control
  first failed two checks FOR THE WRONG REASON: the stub did not answer the
  shared-link call, so the baseline sent no link at all
- `signin-account-sim.js` — WhatsApp sign-in opens the account that carries the
  number (0057). Section 1 runs the REAL `complete-join` in a vm; baseline
  `fn-pre-0057/` reproduces dan's case — a session for
  `wa<number>@wa.trustnet.local` and an empty second account. Section 2 runs on
  the REAL database as `authenticated`, rolled back: a user cannot change the
  number on their own account. Before 0057 it showed the number writable

Added 15 Oct, the October overhaul (testers called the UI/UX "totally
unsatisfactory"; dan marked 28 screens on the screen map, see the handover):

- `saved-words-sim.js` — Release 1 (v0.99.13 / respond r2.8): "Library" is
  "Saved" everywhere, Topic, Notes, no doctors in examples, no Share-list
  sheet, the answer page fills itself from a pasted link. It READS THE DRAWN
  SCREEN (20 screens at 390px), so a comment quoting an old word cannot fail
  it. Baseline `pre-v0.99.13/`; control fails 49 of 56. **ITS FIRST CONTROL
  PASSED THREE CHECKS FOR THE WRONG REASON**: connect.html, collection.html
  and the answer page's from-Saved strip show their words only to someone
  signed in, so a stubbed visitor saw nothing to fail on. Those three are now
  also read from the file. A drawn-text guard must first prove the words it
  looks for are ON the screen it draws
- `recommend-new-sim.js` — Recommend takes something NEW as well as
  something from Saved (v0.99.14). Something typed is saved first - into the
  circle on screen, through `saveRecommendation`, the Save sheet's own code
  lifted into one function - and only then sent; the order is read off the
  recorded wire. A pasted link fills Recommend and the Save sheet (no Fetch
  left anywhere). Baseline `pre-recommend-new/`; control fails 24 of 31.
  Two traps on the way: the app RELOADS FROM THE DATABASE after a send, so a
  stub that answers `[]` wipes the screen and a later step fails for the
  wrong reason (the sim counts reloads instead); and after a send everyone
  it reached is UNTICKED, so a "second press" is a disabled button until the
  test ticks them again
- `signin-email-first-sim.js` — Release 2 (v0.99.15): on every signed-out
  screen that offers a sign-in, the one green button is Continue with email,
  its box already showing, and Continue with WhatsApp is second with its
  instructions under it. What must NOT change: a circle invitation's
  WhatsApp button still JOINS (mint_join_token, never mint_signin_token) and
  its email link carries `?join=`; your own invitation (0059) keeps name,
  location, Sign in. Baseline `pre-v0.99.15/`; control fails 29 of 52 — its
  first control stopped at step one (the old email box was hidden) and so
  exercised almost nothing; every interaction now records a failure and
  carries on
- `first-run-sim.js` — Release 3 (v0.99.16): three steps in dan's order
  (circle, home screen, ask), arrows between, none locked, two on a computer;
  the film only until a circle exists; colour as dots; New circle goes
  straight on to Add friends in the same sheet, which stays open after each
  friend; Add friends is the form at once (no paste box, no Response rate) and
  typing a name offers your people. It found a fault that predated it: for
  someone NEW, WhatsApp was picked but the EMAIL box showed, and a number
  typed there was refused. Baseline `pre-v0.99.16/`; control fails 14.
  home-screen-step-sim, redesign-browser-sim and answer-words-sim were
  rewritten where they encoded the gate and the paste box dan removed

Added 2 Nov, the visual redesign (step 1 of 4, v0.100.0: Riviera, with colour
on top, "built so that we can change it later easily"):

- `theme-sim.js` — every colour is written once, in THE THEME, and the other
  pages carry the same copy. Its proof is not the source: it draws 21
  screens and pages in Chrome (two at computer width) with every colour in the block swapped for a
  SENTINEL, by day and by night, and every coloured thing on screen - text,
  backgrounds, borders, icons - must then show a sentinel; a colour left
  behind is named with its element. Then every piece of text is measured
  against what is really behind it (4.5:1, 3:1 for large), day and night;
  and the frame: the bar floats as glass, the + apart, the list runs on
  underneath, Ask's send sits above the bar, Home wears the band, the icons
  and the manifest follow the theme. Baseline `pre-riviera/`. **ITS FIRST
  RUN FOUND 27 REAL FAULTS**, among them black text at night on every unstyled
  button (a browser's own default), and a table of old circle colours that
  the colour rewrite had itself rewritten, so every saved circle came back
  the wrong colour. A rewrite that maps every `#hex` must not touch the
  tables that READ old colours; their keys are written without the `#`
  Its send-button check then PASSED WITH ITS MECHANISM REMOVED (found by
  sabotage): two people in a circle leave the button in the flow, never held
  at the bottom, and Chrome also lifts a held element by its scroller's
  padding, which Safari may not. The room under the list is now a spacer
  (`.view-body::after`), the check uses a circle of sixteen, and six
  sabotages each break it

  7 Nov (v0.104.0, dan: "the blue is too blueish"; he picked Softer
  cobalt from five drawn options): the first real change of theme. Values
  only, plus two things it exposed, each now checked here: the 99 plain
  fallback colours beside `var()`s still said the OLD blue (sync-theme now
  rewrites them; the check fails on a stale one), and Home's menu button
  ran the band through its glass's `saturate(180%)`, showing louder than
  the band (plain on the band, still glass elsewhere - the check fails if
  the glass goes everywhere). **THE OPTIONS' OWN CONTRAST TABLE MISSED ONE**:
  it compared token pairs, and Recommend sits on `--band-fill` OVER the
  band (4.39); only this sim's measurement of what is really behind the
  text found it. `--band-fill` went 0.18 to 0.14 by day. Four sabotages,
  each caught

  29 Nov (v0.105.0, dan: "go with the canvas colors"): the canvas palette
  drawn after Nova Circle replaced Riviera - grey-white ground, softened navy
  for words and for the band (so the app icon is navy), terracotta for every
  action and the +, muted circle colours. Values only. Its first run found two
  shades 0.1 under 4.5:1 (the tab you are on, grey on a grey chip); both
  darkened. The food tile was moved off terracotta so the action colour means
  only "press me"

- `home-circles-sim.js` — step 2 (v0.101.0, dan: "go with step 2"). Every
  circle is a DISC of its own colour (`tnDisc`, through `tnColour`), on
  Home's band with a New disc, on the Circles screen and beside the name on
  a circle's page; the waiting card leads with who, then the question,
  large; "From your circles" is a row per thing led by a tile saying what
  KIND of thing it is (`tnKindIcon` / `tnKindType`: a restaurant is food
  whatever the word, a word of your own keeps its letter); the film is a
  real frame, the width of the screen. Drawn day and night and USED (discs
  tapped, New opens New circle). Baseline `pre-step2/`; control fails 32 of
  40, and the 8 it passes are what must not change (Answer still works)

- `sheets-sim.js` — step 3 (v0.102.0, dan: "go with step 3"). Ask and
  Recommend arrive as a SHEET that grows out of the button pressed
  (`tnOpenSheet`; read off the animation itself: its first frame must be the
  button's own box), the bar steps aside, and the round x (`close-sheet`)
  goes back to where you were - Home, a circle; none of it on a computer or
  with reduced motion. The bar FOLDS to the tab you are on while you scroll
  down and opens on a scroll up or a tap, which goes nowhere; the + never
  folds. Saved is one card of rows; an item wears its picture, pills, and
  where it stands as ONE switch with the true one lit. Baseline
  `pre-step3/`; control fails 26 of 30. **ITS FIRST CONTROL FAILED FOR THE WRONG
  REASON**: the old page read the live `/version.json`, found itself out of
  date and RELOADED mid-run (the update check working as designed). A sim
  that serves an OLD page must serve a version.json that matches it; this
  one and home-circles-sim now do. Its control then stopped at the first
  missing button; every tap now records and carries on. Seventeen sabotages
  across theme-, home-circles- and sheets-sim, each caught

- `typing-sim.js` — Ask and Recommend on a phone with the keyboard up
  (v0.102.1). dan's iPhone on v0.102.0: the send button showed only after a
  tap in the question, and then sat on it. **`#app` WAS `100vh`, WHICH IN
  SAFARI ON AN IPHONE IS THE SCREEN WITH SAFARI'S BARS HIDDEN**: the foot of
  every screen was below what you could see, and step 3 had moved the button
  into it. Now `100dvh`, with 100vh as the fallback. While a field of the
  sheet has the cursor (`#app.tn-typing`), the button waits at the end of
  the form, and is held again 300ms after the cursor leaves so a tap on it
  stays a tap on it. Chrome cannot draw Safari's bars, so the height is
  checked in the stylesheet; the rest is drawn and used with the keyboard
  modelled as the screen it leaves (360 / 320 px). Baseline
  `pre-v0.102.1/`; control fails 9 of 11 (the 2 it passes are
  preconditions); four sabotages, each caught. The key / card / pin bar
  above the keyboard is iOS's AutoFill: the fields now ask for none
  (`autocomplete="off"`); whether iOS 26 hides the bar is for a real phone

- `night-sky-sim.js` — step 4 (v0.103.0 / respond r2.9, dan: "lets go to
  4"). Sign in opens on the NIGHT SKY (`--night`, your circle as a ring of
  friends among the stars, `aria-hidden`), the name and what Trustnet is
  for in white over it (`.tn-sky-words`), and the sign-in on a sheet below
  (`.tn-login-card`): email box, Continue with email, WhatsApp second, all
  on screen. The answer page wears the same sky with the question IN it,
  large and white; with nothing to show, the sky holds just the name.
  Baseline `pre-step4/`; control fails 22 of 26 (the 4 it passes are what
  must not change). Its first draft of "the line is not said twice" passed
  on the OLD page because the old page had no sheet to look in; it now
  also requires the line in the sky. Six sabotages, each caught

Added 7 Nov:

- `signout-sim.js` — Sign out signs this device out whatever the
  connection does (v0.104.1). Found by `session-cookie-sim` failing on the
  live app: the pages loaded supabase-js `@2`, and 2.119.0 (4 Nov) made a
  failed sign-out (offline, a 5xx) KEEP the session and return an error, so
  the person stayed signed in. `handleClearData` now falls back to
  `signOut({ scope: 'local' })` on an error (Supabase's own advice), and the
  library is pinned. Runs the REAL app with the REAL library the page names,
  the server answering, failing and dropping, a browser each; also requires
  the server to be asked to sign out everywhere FIRST, so a local-only "fix"
  fails. Baseline `pre-v0.104.1/`; control fails 5 of 13 (the 8 it passes
  are what must not change). Five sabotages, each caught. **ONE OF THEM
  FIRST MISSED FOR THE WRONG REASON**: its text, `if (!res || res.error) {`,
  also occurs in the Save code above sign-out, so it edited that, broke
  nothing, and still called itself a sabotage. A sabotage's text must occur
  exactly once; check the count, not just that it was found
- `collection-back-sim.js` — a shared list always has a way back into the
  app (v0.104.2). dan: "once you toggle the view of a collection there is
  no way to get back to the app". Saved > More > View (and the Inbox's
  View list) opened `collection.html` in a window of its own, and the page
  offered its owner nothing that led back. Both now open in the same
  window; the logo is the way back ("‹ Trustnet" when signed in: BACK if
  you came from the app, the app if opened from WhatsApp; a plain logo
  link for a visitor). The page's TN SESSION STORE moved out of `render()`
  (same text) so the way back is there before the list loads. Its first
  picture found the header unreadable at night - it wore `--accent` /
  `--on-accent`, which flip - so it now wears `--band` / `--on-band`, and
  the sim measures it against every colour of the gradient. Runs the real
  app and presses what a person presses; reports whether Chrome kept the
  app or reloaded it on the way back (it reloaded). Baseline
  `pre-v0.104.2/`; control fails 13 of 16 (the 3 it passes: two
  preconditions and the daytime header, which did not change). Seven
  sabotages, each caught - **one only after it was retargeted**: setting
  `signedIn = true` where it is declared disabled nothing, because the next
  line sets it again from the cookie

Added 8 Nov, after the whole-app audit (dan: "test for every screen and
function ... so we dont have to patch all the time"). The audit pressed every
control on 18 screens and 20 sheets, each on a fresh app; none threw. Every
fault it found was one kind - a way out missing, cut off, or in another
window - and nothing in the suite had ever asked "can the person get back?".
The audit's scripts are in `simulation_suite/audit/` (see its README); rerun
them before calling the product done.

- `every-control-sim.js` — **there is always a way out** (v0.104.3). Run it
  before every push that touches `web/`: every screen and sheet opens without
  an error and shows the tab bar, a back or a close; nothing pressable is cut
  off at the edge; no switch that opens, closes or refreshes sits in a row
  that scrolls sideways (Needs filing, More and the Inbox's refresh were all
  cut off at the end of one); what a switch opens can be closed from what is
  then on screen, and the Needs filing tray carries its own Done; from inside
  the app our own pages never open a window of their own (Answer, Privacy);
  the answer page shows a signed-in person "‹ Trustnet" and pressing it goes
  BACK; the film opened from Help has a way back, and opened on its own (for a
  recording) shows nothing extra. About two minutes. Baseline
  `pre-v0.104.3/`; control fails 9 of 15. Seven sabotages, each caught - **one
  first passed for a GOOD reason**: with the tray's Done removed, the Needs
  filing switch, now whole in a row of its own, still closed it. A check that
  the tray carries its own close was added, because a long tray pushes the
  switch out of sight
- `search-prefix-sim.js` — what you type in Saved's search does not vanish
  (v0.104.4). The app showed names starting with what you typed, then took the
  server's answer as final 0.6s later; the server's AI step could say nothing
  fits a half-typed word and its name net wanted whole words, so "mas" showed
  Masseria and then No matches; and a FAILED AI step sent the top of the whole
  library. Section 1 runs the REAL pick and name net lifted from
  `search-library/index.ts`; section 2 types into the REAL app with the
  server answering three ways. The AI's own choices need its key (a Supabase
  secret) and are not run here. Baseline `fn-pre-search-prefix/` +
  `pre-v0.104.4/`

Added 11 Nov, the known-broken list (dan: "do the known broken list"):

- `who-may-call-live-sim.js` — **only the server vouches for a phone or an
  email (0060)**. Real database, rolled back. **A FUNCTION NOBODY GRANTS IS
  CALLABLE BY EVERYONE**: Postgres gives EXECUTE to PUBLIC on every new
  function and Supabase adds anon and authenticated, so `grant ... to
  service_role` restricts nothing - only REVOKE does. 0058 granted
  `record_invite_claim` (the step that says "this number sent the code") to
  the server and never revoked it; `codeless-sim` checked the GRANT and passed
  for the wrong reason. 0060 revokes it and three more, makes
  `link_member_on_signup` take the person from the session (`link_me()`), and
  holds `users.email` to the sign-in address (five functions read it as
  identity; 0057 had done this for the phone). The sim calls each function
  as anon and as authenticated and requires a REFUSAL; requires the server
  path to still record a sign-in; asserts link ROW OUTCOMES; and fails on any
  elevated function a signed-out caller can run that is not on its two
  lists - a new one is a decision, not an accident. `--with-migration` is the
  dry run; `--old` restores `fn-pre-0060/` and fails 19; five sabotages,
  each caught. **Ask the database** (`has_function_privilege`, or run it as
  anon) - never the migration text - who may call a function
- `sweep-duplicate-sim.js` — a suggestion already made is not a failed insert.
  **RUNS THE REAL `suggest-sweep/index.ts`** (and the real `enrich_core.ts`)
  in a vm against a PostgREST-shaped recorder. `watermark-sim.js` was green
  for seven weeks while the live watermark was stuck: it re-implements the
  rule and never offers it a duplicate. **A SIM THAT RE-IMPLEMENTS THE CODE
  CANNOT FAIL THE WAY THE CODE DOES.** Baseline `fn-pre-sweep-dup/`
  reproduces the live answer exactly; three sabotages, each caught - the
  first only after its check asked for the existing row UNCHANGED rather than
  "still dismissed" (a merging upsert keeps `status`, which it does not send)
- `sweep-schedule-live-sim.js` — the job is in 0061, reads its key from Vault,
  holds no key in its text, waits 30s. Every comparison with the key happens
  INSIDE the database; only true/false comes back
- `live-source-live-sim.js` — every live function against the repo: code,
  SECURITY DEFINER, search_path, garbled text, and `circle_accepts_kind`
  EXECUTED with a Hebrew kind. Its parser met three traps in a row: an
  argument type with parentheses (`vector(1536)`), a comment inside an
  argument list, and DROP FUNCTION - creates, alters and drops must be
  applied in the order they appear. `--without=0062` is its sabotage;
  `--with=NNNN` dry-runs any migration that changes functions (0063, which
  dropped the retired functions' halves, was checked that way 16 Nov)
- `functions-pin-sim.js` (16 Nov) — every supabase-js reference in the server
  functions names one exact version, the pages' own. STRUCTURAL ONLY, and
  says so (no Deno here). `--old` reads the files at `a999153` (all `@2`) and
  fails 3; `--sabotage` puts one file back to `@2` and fails 2
- `known-broken-sim.js` — v0.104.5, the REAL app signed in (session set, then
  reloaded so the real boot runs): a declined circle given a custom interest,
  your own number in Add friend, `link_me` on open, the WhatsApp sheet's
  words. Baseline `pre-v0.104.5/` fails 8 of 16; four sabotages, each caught
- Two fixture traps from the live sims. `trg_member_identity` links a member
  row to an existing account AT INSERT, so a row inserted for a test is
  already linked and proves nothing about linking; to model "added before
  they joined", hide the person's number and address (as the database owner),
  insert, put them back. `session_replication_role` is refused to this role.
  And `tools/apply-migration.js --dry` ends with "all statements applied"
  although it sends nothing - read the "(DRY RUN - nothing sent)" header

Added 26 Nov:

- `waiting-card-sim.js` — a question someone asked you reaches Home on its
  own (v0.104.6). Found rehearsing the Kaedan demo: Maya's question was in the
  app's data but not on Home. Home is drawn first and the notifications land
  after it; `ensureNotificationsFetched` redrew only the Inbox, so the card
  appeared only once something else redrew Home - and on a fast connection the
  race went the other way, which is why it had been seen working. Home is now
  redrawn when a question IS waiting, and left alone when none is. The sim
  runs the real app signed in and HOLDS the notifications answer until it has
  proved Home is drawn without it - **A RACE MUST BE MADE CERTAIN, NOT WAITED
  FOR**: a sim that lets the server answer at once passes on the old code
  whenever it wins. Baseline `pre-v0.104.6/`; control fails 3 of 13 (the 10
  it passes are preconditions and what must not change); two sabotages, each
  checked to occur once, each caught

Added 29 Nov:

- `place-id-sim.js` — a place is known by Google's id, and only the id is
  kept (0064, v0.105.0; dan: "fix the id"). **RUNS THE WHOLE REAL
  `enrich_core.ts`**, types stripped by `module.stripTypeScriptTypes`, in a vm
  whose fetch answers as OpenAI and Places text search; plus the real
  `findExistingCanonical` and `librarianCommit` lifted from the page, and the
  live database read-only. Until v0.105.0 the enricher replaced the name and
  address a person typed with Google's, permanently - Google's terms allow
  keeping a place's id and nothing else it returns. A place the person picked
  is kept as picked and never searched again. Baselines `fn-pre-0064/` +
  `pre-v0.105.0/`; control fails 11 of 19 (the 8 it passes are preconditions,
  the database, and what must not change); four sabotages, each counted to
  occur once, each caught. **`enrich-anchor-sim` runs enrichOne's BODY as
  plain JavaScript**: a type annotation inside that body makes it exit 2 with
  no result line - the first draft of this change did exactly that
- `librarian-guard-sim.js` — the librarian's commit writes a shared item only
  for someone it belongs to: the caller made it, or holds it in their own
  Saved. What is filed is the item as stored (name, location), and only its
  maker chooses its place. Every filing call site in the app saves first and
  files second - read one by one before the rule went in, so nothing
  legitimate is refused. RUNS THE REAL `librarian/index.ts` in a vm over an
  in-memory database that records every write. Baseline
  `fn-pre-librarian-guard/` fails 6 of 11; three sabotages, each caught - the
  third by refusing a LEGITIMATE filing, which is the check that the rule is
  not simply "refuse everyone else"
- `add-flow-sim.js` — saving in three steps, a place picked from Google's
  list, your own photo (0065, v0.106.0; dan: "do the three step add", "give
  the option to add a photo but if no photo is added the item should show as
  one with no photo"; no Google photos). Runs the REAL new function
  `place-search` in a vm (signed-out callers and two-letter searches never
  reach Google, the key never comes back, a Google refusal is an error that
  carries Google's own reason with anything key-shaped cut out - the first
  live search, 29 Nov, said only "request denied"), then
  the REAL app in Chrome against a recording stub: the steps, a pick, a photo,
  the save - the recommendation is written, filed with the picked place's id,
  and only THEN the photo goes into the person's own folder and is attached by
  its own update (saveRecs never writes photo_path). Typing on after a pick
  lets the place go. An item with a photo shows it in Saved and across the
  item page through a signed link filled in place; one without shows the
  tile of its kind. Every field kept its id, so the save path is unchanged;
  `recommend-new-sim` now presses Next to reach Save. Photos are readable by
  their owner only, for now (0065 says why). Baseline `pre-v0.106.0/` fails
  13; four sabotages, each caught

Added 1 Dec:

- `place-types-sim.js` — a place picked from Google's list is filed as what
  Google says it is (v0.106.1). dan added Chacoli by picking it: saved with
  its id, filed "other", no kind, no tags - so it could never be suggested
  (the sweep's first gate is a kind). **MEASURED BEFORE BLAMING**: the AI step
  was fine (Cafe Italya, the King David Hotel, Chacoli with a note all came
  back right); given only a name and a town the web search found nothing and
  the model obeyed its rule not to guess, and a picked place is never looked
  up again. Now `place-search` returns each place's types, the app carries
  them with the pick (never stored), the librarian passes them on only with
  the MAKER'S own pick, and `enrichOne` gives them to the AI as evidence and
  takes the category from them through `categoryForTypes` - one rule, shared
  with `resolvePlace`. Runs the REAL place-search, the WHOLE enrich_core (AI
  modelled on what the live one did that day, and with the AI down), the REAL
  librarian, and the REAL app in Chrome. Baselines `fn-pre-place-types/` +
  `pre-v0.106.1/`; control fails 9 of 22 (the 13 it passes are
  preconditions and what must not change); five sabotages, each counted once,
  each caught. `enrich-anchor-sim` runs enrichOne's body on its own and now
  passes it the real `categoryForTypes`, lifted from the file
- **The Google key was invalid from 11 Jul to 1 Dec 2026**, so no place was
  ever confirmed by Google until then. Three faults, found one at a time by
  reading Google's own reason (place-search returns it since `82d5ef6`): the
  key stored in Supabase was not the project's key; Places API (Legacy) was
  not enabled on the project; the billing account was closed after a declined
  card. Requests per day are now capped at 1,250 (about $0.04 each at worst,
  so under $50 a day), with an email alert at 99% of the cap. When the cap is
  reached, the place list and Google matching stop until the next day; saving
  does not
- `rec-invite-sim.js` — a recommendation to a friend not on Trustnet carries
  THEIR OWN invitation (v0.106.2; dan: "he gets the recommendation but not the
  invitation and link to join"). Since v0.22.0 `recShareText` was the item,
  the note and a Maps link, on every door that recommends (all three go
  through `sendRecToMany`). Each WhatsApp or email friend now gets a
  `personalInviteLink` (0059) made just before their button is drawn, in the
  words dan picked of two: "I keep my recommendations on Trustnet. Join me
  there:". A link the server will not make never stops the recommendation; the
  result line names who got it without one. Runs the REAL app in Chrome (Send
  from Saved, three friends: WhatsApp, email, already on Trustnet), reads the
  messages off the buttons the app draws, and checks each code against the one
  recorded for THAT friend; the other two doors are held to the same function
  structurally, and say so. Baseline `pre-v0.106.2/` fails 7 of 15; four
  sabotages, each caught - two only after they named the whole new line: the
  call alone also occurs in the Invite button

Added 5 Dec:

- `answer-split-sim.js` — an answer that names several things is stored as
  several things (respond r2.11 + receive-response; the plan is the doc
  "Answers with several things", dan ticked all three parts). dan typed seven
  Paris places into the answer page's one box; it became ONE item, renamed
  "Delit" by the filing and filed as a restaurant, the other six only in its
  note. Now `receive-response` splits a TYPED list (comma, semicolon or line
  break; never items sent from Saved) with a small model, and `keepAsTyped`
  holds the model to the text: a name counts only if it is IN what was typed
  and is stored as typed, and if anything typed is left over the answer is
  kept whole. Each item is then filed on its own AFTER the reply
  (`EdgeRuntime.waitUntil`; awaited where that is absent). The page shows one
  example ("e.g. Hotel Montefiore") and "+ Add another", whose boxes go as
  items; one name filled from Saved goes as an item too, so it is never split.
  Runs the REAL receive-response in a vm (the filing HELD to make "thanked
  first" certain) and the REAL respond.html in Chrome at 390px. Baselines
  `fn-pre-split/` + `respond.pre-r2.11.html`; control fails 14 of 24; six
  sabotages, each caught - **the first only after the sim counted EVERY answer
  row**: without the "must be in what was typed" rule an invented name came
  out as an EMPTY extra answer, which a filter on truthy names hid
- `answer-share-sim.js` — "Untick to send it to them only" keeps an answer to
  the asker (respond r2.12 + v0.106.3 + receive-response; dan: "go"). Since
  v0.52.0 (10 Aug) the answer page's box was never sent: **THE LINE WAS
  WRITTEN INTO THE TEST COPY OF THE PAGE** (`respond_script.js`), never into
  `web/respond.html`, and the server takes a missing value as shared - so all
  79 live answers (read 5 Dec) were stored shared, and the suggestion sweep,
  the one reader of `query_responses.shared_to_network`, could offer any of
  them to people in the asker's circles. The app's Answer from Saved sent
  nothing either. Now the page sends the box (one choice for every name), the
  app sends each saved item's own setting, and the server takes an item's own
  setting, then the answer's, then shared for an older page. Runs the REAL
  receive-response in a vm, the REAL respond.html in Chrome at 390px (the box
  pressed, then the request the page REALLY SENT put through the real server),
  and the REAL app signed in (Answer from Saved, one shared thing and one
  private). Baselines `respond.pre-r2.12.html` + `fn-pre-share/` +
  `pre-v0.106.3/`; control fails 11 of 26 (the 15 it passes are
  preconditions and what must not change); four sabotages, each counted once,
  each caught. `suggestions-sim`'s check "the answer page SENDS the value"
  had read the copy and passed; pointed at the real page on 8 Nov it failed
  unseen (item 16)
- `inbox-answers-sim.js` — an answer of several things is ONE Inbox card, and
  every answer is drawn and linked by what the thing IS (v0.107.0 +
  enrich_core + build-sheet; dan: "go"). The first real split answer (seven
  Paris places, 5 Dec) showed three faults: seven cards each repeating who and
  the question, plus the "answered with 7" notification line; Jardin du
  Luxembourg looking like a hotel - its kind was right ("public garden") but
  **THE PICTURE READ THE SHARED TYPE, AND TRAVEL WAS DRAWN AS A BED**, and
  Google's "tourist attraction" was read before "museum"; and no links in the
  Inbox, while the answer sheet and the question screen took theirs from the
  CIRCLE (dd's is dining) and Saved offered Booking for the garden. Now: one
  card per person per question, the notification line left out; the picture
  from the kind first (`tnPicKind`), travel a pin; links from the item
  (`itemFindLinks`) everywhere an answer is shown - Maps by Google's id
  (`query_place_id`), Booking only for somewhere to stay; each answer's item
  arrives with the answer (`querySelect()`, through the shared
  `CANONICAL_FIELDS` - a star would carry the embedding, and
  `field-contract-sim` fails on a hand-written list, as it did on the first
  draft); `categoryForTypes` reads the specific before the
  general, and build-sheet's own copy of it is gone. Runs the REAL
  `categoryForTypes` and the REAL app signed in as dd against a server that,
  like PostgREST, returns an answer's item only when asked; the seven items
  are the live rows. Baselines `pre-v0.107.0/` + `fn-pre-type-order/`;
  control fails 23 of 34 (and shows the old answer sheet drawing the garden
  with a bed and Booking); eight sabotages, each counted once, each caught.
  `--shot=FILE` saves a picture of the card

Added 6 Dec:

- `sent-arrives-sim.js` — a recommendation sent to you reaches an app that is
  ALREADY OPEN (v0.107.1; dan: "he doesnt see it"). dan sent Jardin du
  Luxembourg to dan test2: the send worked (a pending suggestion, readable by
  dan test2's account), but his page had been open since before it, and
  suggestions were fetched ONLY when the app opened - not by the minute's
  `refreshLive`, not by the Inbox's ↻, not on coming back to the app, never
  counted on the badge - and a send makes no notification (0031). Now one
  fetch (`fetchSuggestions`) and one merge (`mergeSuggestions`) serve all
  four; a new one toasts who sent what ("dan sent you …") and counts on the
  badge; the first load stays silent; anything decided on this device
  (`markSuggestionDone`) stays out even if a fetch begun before Save or Not
  for me lands after it. Runs the REAL app signed in as dan test2; the server
  adds suggestions WHILE IT IS OPEN; the minute's refresh is the real timer,
  waited for (about a minute); the race is made certain by HOLDING a fetch
  that still lists the card. Baseline `pre-v0.107.1/`; control fails 7 of 14
  (the 7 it passes are preconditions and what must not change); nine
  sabotages, each counted once, each caught. **ITS RACE CHECK FIRST FAILED
  UNDER LOAD FOR THE WRONG REASON**: it grabbed the button before ↻ redrew
  the Inbox, so the press went to a button no longer on screen. It now presses
  by selector after the redraw and requires the server to have been told
  before it judges the card
- `rec-delivery-sim.js` — a recommendation to a friend NOT on Trustnet is
  delivered BY TRUSTNET (v0.107.2 + new function `send-rec`; dan: "he should
  get it whether by mail or WhatsApp depending how i registerd him in the
  circle and of course he should get an invite"). dan pressed Send four times
  for Test3 (added by email): four invitations were made and nothing went -
  the app could only draw a button opening the SENDER's own mail app, and on
  Recommend it was drawn under the Send button held at the foot of an iPhone
  screen. Now `sendRecToMany` hands every friend not on Trustnet to
  `send-rec`, which emails them through Resend (the path questions use) with
  their own invitation (0059, made as the caller), or sends a WhatsApp by
  the template `WA_REC_TEMPLATE` names - **unset until Meta approves one**,
  and until then the friend comes back `whatsapp_template_pending` with the
  invitation made, and the app shows its tap-to-send button carrying it. The
  result line sits above Send and is scrolled into view. RUNS THE REAL
  `send-rec` with the REAL senders of `_shared/channels.ts` in a vm (Resend and
  Meta recorded; the database answering with RLS and 0059's rules), and the
  REAL app at 390 x 664 on Recommend and Send from Saved. Baseline
  `pre-v0.107.2/` and no function; control fails 13 of 17 (and shows the old
  Email button off the screen); seven sabotages, each counted once, each
  caught - **the seventh only after a check was added**: putting the result
  back under Send broke nothing, because the scroll into view also brought
  it on screen, so the sim now also requires it ABOVE Send. The scroll on
  Send from Saved has no sabotage, and the sim says why: that sheet grows
  upward and keeps its foot on screen by itself (measured). **FOUR CHROMES AT
  ONCE TOOK THE WHOLE SESSION DOWN TWICE** and failed the first scenario of
  each for the wrong reason (a 30-second run took 26 minutes); `THROTTLE=6`
  slows one browser's CPU instead - a slow phone without a swamped machine -
  and passes. `rec-invite-sim` now guards the fallback: its stub does not
  answer `send-rec`, so it exercises the tap-to-send path, unchanged
- `item-links-sim.js` — **every thing arrives with every way to reach it,
  from ONE rule** (v0.107.3 + `_shared/item_links.ts`; dan: "an item with no
  connectivity is practically worthless", and "before you build do a
  thorough review"). HaBasta, sent by Test3, reached dan's Inbox with no link:
  the suggestion card drew the item's website or nothing. The review then
  found FOUR link rules - `itemFindLinks` (item page, answers), `domFindLinks`
  (the Library sheet, by the CIRCLE's type), `respFindLinks` (the answer
  sheet's cards, the same), and the card's website-or-nothing - and screens
  with none at all: Saved's rows, Home's From your circles, the shared list
  (it never drew even the website it was sent), the email to a friend (one
  Maps link), Taste Match. Now `tnItemLinks` is the rule, `itemLinkButtons`
  adds the phone and WhatsApp, `itemLinksRow` draws it on every card, and
  `itemLinksText` writes it into a WhatsApp text; the server's copy
  (`itemLinks`) feeds `get-collection`, `send-rec` and `taste-matches`.
  Website first; a book Amazon, gear Find to buy, a person LinkedIn; a place -
  OR SOMETHING NOTHING SAYS IS NOT ONE - Maps (on Google's id when known) and
  Booking only for somewhere to stay; Google always last. A bare "basta" gets
  Maps and Google (it got "Find to buy"); ski boots still get no map. Home's
  feed loads its items from the shared table (`feedLoadItems`) so it knows
  the kind and the id; a link pressed on a Saved row opens the link, not the
  item (the click handler lets an `a[href]` inside a row through). Recommend
  offers Google's places as the Save sheet does, so a new place goes out with
  Google's id. Runs the client and server rules over the same 22 items in
  both shapes and requires IDENTICAL links; the REAL app signed in at 390px
  on eleven screens; the REAL `get-collection`, `send-rec` and
  `taste-matches` in a vm (the last over a database that returns ONLY THE
  COLUMNS AN EMBED NAMES - a recorder returning whole rows would pass the old
  select); `collection.html` drawn in Chrome. Baselines `pre-v0.107.3/` +
  `fn-pre-item-links/`; control fails 21 of 28 (section 1's ten rule checks
  cannot run without a rule); thirteen sabotages, each counted once, each
  caught. `--shot=DIR` (and `SCHEME=dark`) saves Inbox, Home, Saved and Taste
  Match. Its lifter met two traps: balancing parentheses stopped at a
  function's parameter list (a function ends only at its closing brace), and
  an apostrophe in a comment ("Google's") opened a string that never closed -
  comments are skipped now. Dead code went with it: `suggestionsSectionHtml`
  and `networkFeedHtml`, neither called. `links-sim`, `field-contract-sim` and
  `suggestions-sim` were pointed at the one rule; one check in each of the
  last two is marked RETIRED 6 Dec with the reason (a hotel with no town now
  gets Maps and Booking, by dan's rule); `contact-sim` and `seam-sim` read
  `itemLinkButtons` / the card's `itemLinksRow` now. **`ask-recommend-sim` AND
  `send-to-many-sim` HAD CRASHED SINCE v0.107.2** - their vm stubbed neither
  `fnPost` nor `tnShowResult` - and nobody saw it, because v0.107.2 ran only
  its own sims; both run again (38 / 36). The Needs filing tray is the one
  place a thing is drawn without links, on purpose: its row is a row of
  circle buttons, and the same thing is in Saved with its links.
  **Every sim run one at a time on 6 Dec (134): 120 green.** The 14 that print
  failures print the same against an untouched copy of HEAD - stale checks
  (item 16 below), and `whatsapp-name-sim`, which still makes the call 0058
  refuses on purpose. Comparing against HEAD from `git archive`: it writes LF
  where this checkout has CRLF, and two sims (codeless, schema) count one
  check differently for that reason alone

Added 16 Dec:

- `recommend-fresh-sim.js` — **a new Recommend starts empty** (v0.107.4).
  dan pressed Recommend on his ski circle and it opened with Dyo Liskaria
  picked, sent earlier from his leros circle; Send would have sent it to the
  ski circle. The pick (`AppState.queryItemId`) is kept after a send on
  purpose - a second press re-sends THAT item, never a copy - but nothing ended
  it when the screen was left. Now leaving the screen (`showView` away from
  `query`) calls `qForget`: the pick, and a link read there, whose website and
  picture went onto the NEXT new thing typed, and which was never read again if
  pasted again. A send still SAVING when the screen is closed no longer sets
  the pick. Switching verb or circle keeps it, as before. Runs the REAL app
  signed in, phone (390 x 664) and computer (1280 x 800, dan's window),
  against a stub that REMEMBERS writes (the app reloads after a send); the
  mid-save close is made certain by HOLDING the save. Baseline `pre-v0.107.4/`;
  control fails 9 of 28, and shows Send on ski sending Dyo Liskaria to both
  ski friends (the 19 it passes are preconditions and what must not change);
  five sabotages, each counted once, each caught

Added 17 Dec:

- `whatsapp-choice-sim.js` — **a WhatsApp friend gets it from Trustnet OR
  from your own WhatsApp, and a whole group can get it from you** (v0.108.0;
  the doc "WhatsApp recommendations: from Trustnet, from you, and to a group",
  dan: "go with all recommendations build 1 & 2"). No app may send from a
  person's own number, so "from you" is the tap-to-send button: your WhatsApp
  opens in your chat with that friend, the whole message written
  (`recShareText`: the place, your note, every link, THEIR OWN invitation),
  and you press Send. A switch, "WhatsApp friends get it: From Trustnet /
  From my WhatsApp" (`tnWaWayRefresh`, drawn like Ask | Recommend), shows on
  Recommend, Send from Saved and the Save sheet ONLY when someone ticked was
  added by phone and is not on Trustnet; it starts on From my WhatsApp and is
  kept on the device (`localStorage` `tn_wa_way`). Those friends skip
  `send-rec`, are NOT counted as sent (Trustnet cannot know you pressed Send),
  stay ticked, and a pressed button says so. The Save sheet stays open on its
  buttons and Save becomes Done (it closed and lost them). "Share to a
  WhatsApp group" opens WhatsApp with NO number, the message carrying the
  CIRCLE's link (its Invite button's, `circleInviteLink`): the circle on screen
  on Recommend, the item's own on Send from Saved; nothing is sent in the app.
  **WHATSAPP MUST OPEN IN THE PRESS ITSELF** - an iPhone refuses an app opened
  after the page waited, which Chrome allows - so the link is fetched before
  (`tnGroupPrefetch`, on a pick and as Send from Saved opens), and when it is
  not here, or the thing was just typed and must be saved first, the press
  prepares and an Open WhatsApp button appears; the sim records whether every
  `window.open` happened INSIDE the press. Its first pictures found two faults
  no check had asked about: the switch drawn like the Degree buttons, where the
  way that was OFF wore the action colour; and the list of people on Send from
  Saved shrinking to a 6px line once the sheet grew (a scrolling box in a flex
  column may shrink to nothing - `flex:none` now, and checked). Baseline
  `pre-v0.108.0/`; control fails 33 of 54 (the 21 it passes are
  preconditions, what must not change - the old list kept its height, having
  nothing below it - and two that pass because the old app does nothing
  there); ten sabotages, each counted once, each caught.
  `--shot=DIR` saves ten pictures. `rec-delivery-sim` now sets From Trustnet
  (it is about Trustnet sending); `send-to-many-sim` and `ask-recommend-sim`
  lift the new functions; `recommend-new-sim` follows `qSaveTyped`. Not here:
  WhatsApp itself, and whether an iPhone keeps the app when you come back.
  A drawing in a RENDER function must not fetch: the first draft fetched the
  circle's link inside `modalShareRec`, and two vm sims that lift it crashed
- `recommend-box-sim.js` — Recommend no longer shows the grey contacts box
  (v0.108.1; dan: "remove"). "4 contacts · 3 WhatsApp · 1 email" sat under a
  list that already names everyone and how each is reached, and it counted
  the way a member was ADDED, so a friend on Trustnet showed as WhatsApp.
  `#q-routing` is now drawn on Ask only, where it carries Degree 2's "+D2
  anonymous"; the verb switch redraws the screen, so the box goes and comes
  back with it. Judged as DRAWN, and the screen's text is read for "N
  contacts". Harness copied from `whatsapp-choice-sim`. Baseline
  `pre-v0.108.1/`; control fails 5 of 16 (the 11 it passes are preconditions
  and what must not change: Ask, Degree 2, the list, Send); two sabotages -
  the box back on Recommend, the box off Ask too - each counted once, each
  caught

Added 6 Oct:

- `version-check-sim.js` — the app notices when it is out of date and replaces
  itself. Mostly asserts what the checker must NOT do: reload in a loop, or
  reload over a modal, the film, or a cursor in a field. Baseline
  `index.pre-v0.99.8.html`. **IT WAS LYING TO ITSELF ON THE FIRST RUN**: it
  shared one vm between scenarios and reset the throttle with
  `ctx.TN_VERSION_CHECKED = 0`, which does nothing — that is a `let` inside the
  lifted script, a lexical binding and not a property of the context. Five
  checks were passing because the function never ran. Each scenario now builds
  its own vm. **A SHARED CONTEXT BETWEEN SCENARIOS IS A TRAP**: state that
  looks resettable from outside often is not

Added 27 Sep:

- `answer-words-sim.js` — two screens that answered a person in the wrong words
  or in the wrong place (v0.99.3). Baseline `index.pre-v0.99.3.html`; control
  fails 16 of 18. It RENDERS what it asserts: opens the real modal in headless
  Chrome, types a name, and reads the screen — including that the note sits
  ABOVE Paste a number in the document and that the results list is left empty
  so nothing is pushed off a phone

Added 26–27 Sep, for the Muse connector:

- `connector-guards-sim.js` — the promise is "a connector can DRAFT a question
  and cannot SEND one", and this is what makes it true. Its control is a
  SABOTAGE, not an old file: the code is new, so "before" does not exist and a
  baseline control would FATAL rather than fail. Six mechanisms are disabled in
  turn (`neuter-tests.sh` is the pattern) and ten guards must break. TWO OF
  THEM DID NOT, on the first run — one matched an `asMember()` elsewhere in the
  file, one matched `connector_draft_discard`'s identical `where`. Both now
  scope to the thing they are about. Run the sabotage before believing a new
  assertion
- `connector-live-sim.js` — 0053 against the REAL database as role
  `authenticated`, always rolled back. Proves RLS is on by requiring a
  foreign-owner insert to be REFUSED before it claims anything, then checks
  single-use claiming, revocation, and that NO member's phone number appears in
  what the confirm page is given. Exits 2 cleanly until 0053 is applied

Added 25–26 Sep, same rule:

- `server-phone-sim.js` — lifts **the real `toE164`** out of
  `_shared/utils.ts` into a vm (there is no Deno here, so the one type
  annotation is stripped and the REAL BODY runs) and proves the server stops
  inferring a country too. Baseline `fn-pre-2026-09-26/`; its control fails 12
  of 23 and PRINTS THE BUG — the old rule turns a British `07911 123456` into
  `9727911123456`. Its structural checks read the source with comment lines
  removed: the first run reported FAIL on correct code because the new comment
  QUOTES the two deleted lines, which is the 25 Aug trap exactly
- `one-normaliser-sim.js` — lifts **the real phone layer** into a vm twice, once
  with libphonenumber and once without, and checks that the country is ASKED
  for rather than guessed. Baseline `index.pre-v0.99.2.html`; its control fails
  36 of 37, and the one that survives is the line proving the library is absent

**Measured 7 Oct by running every one of them** (`for f in *-sim.js; do node
$f; done`): 102 files, **49 green**, 52 that open `/home/claude/...` — a
container path that does not exist here — and exit 1 on ENOENT without
asserting anything, and `respond-words-sim.js`, which failed 2 inside that loop
and passes 38 of 38 run alone. `webhook-signature-sim.js` was added after the
run and is green. **Count them before quoting a number.** This line said "26"
for four days after the true figure had passed thirty.

**Revived 8 Nov 2026.** The 55 sims that opened `/home/claude/...` had silently
stopped testing anything, among them the guards for Needs filing (`tray-sim`),
search (`search-sim`, `searchdisplay-sim`), edit and delete (`editdel-sim`) and
every screen (`screens-sim`) - the things dan found broken on 7-8 Nov. Each now
starts with `require('./home-claude-paths')`, which points the old addresses
at today's files (and never lets a sim write into `web/`). Run as they stood,
33 passed. Brought up to today where the SIM was out of date - version pins,
form fields renamed, ids now required by `saveRecs`/`saveCanonicals`, a domain
that moved - and never where the product was wrong: **51 run green, 4 retired**
to `retired/` (`RETIRED.md` says what replaced each), and 21 single checks
that asserted something dan later replaced are marked `RETIRED 8 Nov 2026` in
place with the reason. Two traps from doing it: a retirement edit that counted
brackets ran past a `)` inside a string and appended a whole file to itself;
and a handler added to forgive one known error in a fake page swallowed a real
one, so the sim stopped halfway and exited 0. **A sim that exits 0 must also
have printed its result line** - check both.

Eight were added
10–19 Sep, and three of them run against the REAL database as role
`authenticated` with RLS in force, in a transaction that is always rolled back:
`inbox-save-live-sim.js`, `sheet-recall-live-sim.js`, `people-search-live-sim.js`.
Each proves the environment before asserting anything — a foreign-owner insert
must be REFUSED, or RLS is not on and nothing below it is evidence.

**IF A CHANGE ADDS MARKUP TO A RENDER FUNCTION, THE TEST MUST RENDER IT.**
On 16 Sep the Add to Library dialog was completely broken in production
(`ReferenceError: editId is not defined` in `modalAddRec`) while the suite was
green: `save-and-send-sim.js` asserted 24 correct things about the three helper
functions and never called the builder that uses them. A vm over a hand-built
DOM cannot catch a render that throws. `modal-render-browser-sim.js` now loads
the real page in headless Chrome and calls every modal builder there is; a builder that
throws is a screen that does not open. It needs Chrome and skips cleanly (exit
2) without it. Since 21 Sep it also checks its own hand-kept list against every
name `openModal` dispatches — the list had already missed `sheet-send`.

`redesign-browser-sim.js` (v0.95.0) goes further: 27 screens drawn at phone
width, then USED — the first-run steps, Paste a number, Degree 2, the verb
switch, the Save sheet's send. **Headless Chrome on Windows will not open a
window narrower than ~512px**; `--window-size=390` silently lays out at 512
and crops, so any phone check must render inside a 390px iframe, as this one
does. And a probe injected into the page must never search `document.body` —
its own source is in there.

The other files in that directory did not run on this machine until 8 Nov -
they opened a container path that does not exist here. See "Revived 8 Nov
2026" above: they run now, through `home-claude-paths.js`.

**`core.autocrlf` is true on this machine.** A file a patch writes with LF comes
back from the next checkout with CRLF, and any sim that slices source with
`indexOf('
}
')` then silently finds nothing. `delivery-errors-sim.js` went
from 36 green to a crash that way, with no line of the product changing. Read
source through a `.replace(/
/g, '
')` and the trap does not exist.

**A STRUCTURAL ASSERTION MUST READ CODE, NOT THE COMMENTS ABOUT IT.** Three
sims in one session (26–27 Sep) reported FAIL against correct code because the
fix's own comment quotes the string it removed — which is what a good comment
does. Read the source through a filter that drops whole `//` lines before
asserting that something is absent. This is the 25 Aug trap below, and it
recurs every time a change is explained properly.

**A guard that passes for the wrong reason is worse than no guard.** Four did
on 25 Aug, in a session about guards: one searched for an identifier that
already existed in the baseline for an unrelated reason; one anchored on a
phrase that first occurs in the comment written directly above the fix; one set
up its own state too late and blamed the code; one asserted on a mocked value
that is identical before and after. Check what a new assertion does against
`--old` before believing it.

**A SABOTAGE CONTROL DECAYS.** `connector-guards-sim.js` disables nine
mechanisms and requires sixteen guards to break. Two of its sabotages silently
stopped sabotaging: one was a literal string written against 0053 that stopped
matching when 0054 inserted a line into the same `WHERE`, so it went on editing
superseded text, broke nothing, and STILL REPORTED ITSELF as a disabled
mechanism. Check what each sabotage actually breaks, not just that the control
exits non-zero.

**MIGRATIONS ACCUMULATE.** A sim reading them as one document must take the
LAST definition of a function, the way the database does. Splitting on the
first `create or replace function connector_draft_claim` found 0053's
superseded body and failed against correct code (26 Sep).

**A MIGRATION DRY RUN CANNOT FIND A MISSING FUNCTION.** Running every statement
in one transaction and rolling back catches syntax and ordering. It does not
catch name resolution, because `create or replace function` parses a body
without resolving the names in it. 0053 passed a clean dry run and then raised
`gen_random_bytes(integer) does not exist` the first time anything called it —
pgcrypto is in `extensions` on Supabase, not `public`. Only executing the
function finds this.

**Each sim names the baseline its OWN fix was made against.** A single shared
"original" snapshot already contains the sibling fix, and its control passes —
which by the rule above means the suite is measuring nothing. That happened once
on 24 Aug and was caught only because this file says to check.

Postgres is not installed in a fresh container and `/tmp` is wiped between
sessions. See `simulation_suite/REPRODUCE.md`.

**Assert row outcomes, never the absence of an error.** With only a `select`
policy a `DELETE` does not error — it silently removes nothing, and a guard
reading "no error" passes for the wrong reason.

---

## Data model, the parts that matter

`canonicals` is **shared** — one row per thing, used by every member's library.
`recommendations` is **per member** — `owner_id`, note, rating, tags, circle.
A member owns their own library entry and may edit it; **the name is not
editable**, so the canonical's name is stable shared identity.

`query_responses.canonical_id` splits the two populations cleanly: **65 answers,
56 entities** of 121 live rows. An answer is a reply to a query, hanging off the
entity it is about. Both are canonicals. Any rule that matches names across the
whole table must exclude answers, or it will compare one opinion to another.

Columns that look useful and are not: `type` is uniformly `place` on every row.
`kind` is free text, bilingual, 43 distinct values, absent on 63 of 122.

**TWO CATEGORY COLUMNS, AND THEY ANSWER DIFFERENT QUESTIONS** (0045). Getting
this backwards is the most likely mistake in this schema:

- `recommendations.category` — **yours**. Free text, per member, a USE-CASE:
  "shabbat dinner", "quick lunch". Everything the OWNER sees goes through
  `recCategory(rec, can)` in the client: their word if they set one, the
  canonical's shared type if not.
- `canonicals.primary_category` — **shared**. One of eight, a TYPE. Invisible
  to the owner. Exists only so suggestions and taste-match have something
  comparable across accounts.

Display and filtering for the owner → `recommendations.category`. Anything that
crosses accounts → `canonicals.primary_category`. Never the other way round.
`other` is not a category, it is the fallback — which is why it failed as an
identity discriminator on 24 Aug.

---

## Known broken, in priority order

Everything on the 23 Aug list is resolved. Items 1 and 4 were fixed on 24 Aug
(v0.73.0 / v0.73.1); item 2 turned out never to have happened; item 3 survives
restated below. All fifteen unchecked writes across nine edge functions were
fixed on 24 Aug, guarded by `unchecked-writes-sim.js`. What remains:

**11 Nov 2026, dan: "do the known broken list".** Items 1, 2, 3, 5, 7, 11 and 12
are fixed below (5 on 16 Nov). The same pass
found a hole that was on no list: **0060**, see "Added 11 Nov" under Testing.
Migrations 0060, 0061 and 0062 were applied that day (0063 on 16 Nov). The
sweep function and v0.104.5 went live with the push of 16 Nov 08:03 UTC
(`a999153`): the site showed v0.104.5 at 08:03:55, all 23 functions were
redeployed, the public E2E passed, and the sweep's 08:05 run moved its
watermark from 21 Sep to 8 Nov, counting 2 existing suggestions as
`already_suggested`. dan has still to sign in once with WhatsApp to see the
server path after 0060.

1. ~~A circle can be `declined` and `confirmed` at once.~~ **Fixed 11 Nov
   (v0.104.5)**: adding a custom interest deletes the circle's decline first.
   It had happened: one live circle was both. Guard `known-broken-sim.js`.
2. ~~`migrations/0044` does not exist.~~ **Recorded 11 Nov (0062)**: its
   statements were the five identity functions of 0041 running SECURITY
   DEFINER with `search_path = public, pg_temp`. Every live function now
   matches the LAST definition in `supabase/migrations` + `migrations` (two
   folders, read in number order - a check that reads only `migrations/`
   reports 26 functions with no source that do have one). The same compare
   found **`circle_accepts_kind` with every Hebrew word garbled** (0029
   applied through something that read UTF-8 as Windows-1252), so 19 items
   with a Hebrew kind could never reach "From your circles"; 0062 re-applied
   it. Guard `live-source-live-sim.js`.
3. ~~The sweep schedule is not in the repo.~~ **Fixed 11 Nov (0061 + the
   sweep function)**. The schedule is in 0061; its key was moved from the
   job's text into Vault (`suggest_sweep_key`) inside the database, never
   printed; the wait is 30s. **The real cause of the time-outs** (69% on 11
   Nov) was underneath: every run since 21 Sep hit a suggestion that already
   existed, counted the duplicate as `insert_failed`, and so never moved its
   watermark - each run re-read everything since 21 Sep and created nothing.
   The code's comment said "onConflict does nothing"; the code did a plain
   insert. Now ON CONFLICT DO NOTHING. Guards `sweep-duplicate-sim.js`
   (runs the real file), `sweep-schedule-live-sim.js`.
4. **Identity Tier 1 needs a discriminator** before the triggers are armed.
   `primary_category` does not work — `other` is the fallback, not a category.
   Normalised name **plus exact location** gets all five live collision groups
   right. Not needed for beta.
5. ~~Three live edge functions have no source in this repo.~~ **Retired 16 Nov
   (dan: "yes")**. `accept-invite`, `classify-rec` and `public-list` had been
   deployed from an old OneDrive directory (found 6 Oct). Read 11 Nov: nothing
   in the app or any function called them; `invites` and `public_lists` had 0
   rows; `classify-rec` (removed from the app 4 Aug, v0.36.0) still held the
   OpenAI key and would rewrite any SHARED item for whoever was signed in.
   Their code, each with the `_shared` files it was built with, is in
   `supabase/retired-functions/` (README: what each did, how to bring one
   back) - OUTSIDE `supabase/functions/`, so the deploy workflow never
   republishes them. Deleted with `supabase functions delete`; each now
   answers 404, and the live functions are exactly the repo's 23. Their
   database functions were recorded in 0062 and dropped in 0063. The two empty
   tables were left.
6. **`saveCircles` still writes the whole array.** Left deliberately: `circles`
   has no foreign key except `owner_id`, so no poison vector. Same shape, no
   known risk.
7. ~~"That's your own number" never fires.~~ **Fixed 11 Nov (v0.104.5)**: the
   loader reads `users.phone` into `userProfile.phone`; `_authPhone` is gone.
   The baseline, given your own number, looked it up, rewrote your circles and
   added you as your own member. `matrix-sim.js` had check 8 green throughout
   because it SET `_authPhone`, which the app never did. Guard
   `known-broken-sim.js`. The old text: `web/index.html:9598` guards
   against adding yourself as a member by comparing the typed number against
   `AppState._authPhone` and `AppState.userProfile.phone`. Neither is ever
   written. `_authPhone` is read in that one line and assigned nowhere in the
   file. And `users.phone` **does exist in the schema** (0001) — `loadUserData`
   selects `*` but the profile object it builds omits the column, so
   `userProfile.phone` is always undefined. The guard has always been dead.
   Corrected 26 Sep: an earlier version of this line said the column was not
   selected, which understates how cheap the fix is — it is one more field in
   the map at `web/index.html:1828`. Doing it would also give
   `PHONE_DEFAULT_COUNTRY` a real signal to use instead of assuming Israel.
8. ~~Invite joins keyed their claim on the circle's shared invite token.~~
   **Fixed 10 Oct (0058, `6d6dd61` + v0.99.10 `f164b65`)**: a join mints a
   one-off code (`mint_join_token`), the claim is keyed on it, and
   `record_invite_claim` refuses the shared token. The first draft of 0058
   broke every plain sign-in (an unassigned record in its return); a
   rolled-back dry run that EXECUTED it caught that before it was applied.
   The bigger hole beside it — a webhook that acted on unsigned messages — was
   closed the same day, `9f973a1`.
9. ~~WhatsApp sign-in can land in a second, empty account.~~ **Fixed 10 Oct
   (0057, `77f4ba3`)** — `complete-join` found the account by phone, then
   minted the session for `wa<number>@wa.trustnet.local` regardless. Confirmed
   on dan's phone: WhatsApp sign-in now opens his email account. What remains:
   someone who signs up by email with NO number on their profile still gets a
   separate account from WhatsApp sign-in; the complete answer is a "connect
   WhatsApp to this account" step, not built.
10. **The reply link's own pass (0056) has not been seen signing anyone in on a
   real phone.** Simulated, and its server path verified live with a made-up
   pass; on dan's iPhone it either opened where he was already signed in or, once,
   landed on Sign in unused — probably expired. dan: leave it for now.
11. ~~An answerer is linked only when the asker next opens that circle.~~
   **Fixed 11 Nov (0060 + v0.104.5)**: every open calls `link_me()`, which
   links the signed-in person wherever a member row carries their number (as
   the server holds it) or their sign-in address. On 11 Nov 3 of 21 unlinked
   members matched a user by phone. NOTE `trg_member_identity` already links
   a row at INSERT when the person exists; the gap was only for people added
   BEFORE they joined - which is what a test fixture must model.
12. ~~Inside WhatsApp the home-screen sheet says "you stay signed in".~~
   **Fixed 11 Nov (v0.104.5)**: it says Chrome is a separate app and will ask
   you to sign in once more. Elsewhere it still says "You stay signed in",
   which is true there (v0.99.11).
13. **An account made from a personal link (0059) has no phone**, so a later
   WhatsApp sign-in on ANOTHER device makes a separate account. Deliberate:
   the inviter typed that number and the person never proved it. The answer
   is a "connect WhatsApp to this account" step, not built.
14. **`web/hs-test/` is temporary** — the home-screen and WhatsApp-hop test
   pages. Remove once Android testing is done.
15. ~~The edge functions load `supabase-js@2` unpinned.~~ **Pinned 16 Nov**
   (dan: "Pin supabase-js in the server functions to 2.119.0"): four esm.sh
   imports, the jsr: type import in `_shared/library_recall.ts`, and the
   `deno.json` import map. The push of 16 Nov 08:03 had already built every
   function on 2.119.0, because that was npm's newest that day; the pin changes
   nothing that runs, and stops the next push moving silently. Guard
   `functions-pin-sim.js`.
16. **`codeless-sim.js` prints "37 passed, 7 failed" and exits 0**, so the 8 Nov
   revival counted it green. Its seven failing checks read today's
   complete-join and webhook and look for code since restructured. Its check
   on `record_invite_claim` was retired 11 Nov (it passed for the wrong reason,
   see 0060). **`enrichment-sim.js` does the same** (found 16 Nov): "33
   passed, 1 failed", exit 0. Its failing check wants `handleSaveRec` to call
   `requestClassify` directly; since v0.99.14 it goes through
   `saveRecommendation`, which does - the check is stale, the product is not.
   **`suggestions-sim.js` does the same, and once hid a real fault** (found 5
   Dec): its "the answer page SENDS the value" was red from 8 Nov while the
   answer page's sharing box really did nothing (see `answer-share-sim`).
   That check and two beside it now read today's code; 10 stale checks
   remain, and it still exits 0. Before quoting a count, grep each sim's
   output for "failed" as well as reading its exit code.

---

## To do

Decided or found, not built yet:

1. **Instagram and TikTok links fill nothing in.** Tested 29 Oct on real
   public links with the link reader's own fetch (`ingest-link`). Instagram
   answers with its sign-in wall: title "Instagram", no description, no
   picture. A TikTok video page answers, but its title is "TikTok - Make Your
   Day" and there is no description, so the AI step has nothing to read. The
   TikTok CAPTION is in the page the reader already downloads (in the page's
   embedded data) and is thrown away with the scripts. TikTok's official
   oEmbed returned no caption and no author. Tested from a home connection;
   Supabase's servers may fare worse, so paste one of each into Save on a
   phone before building anything. Three parts:
   - TikTok: hand the caption the reader already has to the AI step.
   - Instagram: the legitimate route is Meta's official oEmbed through
     Trustnet's Meta app, which needs Meta's approval ("oEmbed Read"). Until
     then the link is kept and the person types the name.
   - What the Save sheet says when a link gives nothing. The AI is told not
     to answer with the website's name, and a low-confidence answer shows
     "Filled what I could"; what a person actually sees for these two links
     is not checked.
2. **"Share everything I've saved"**: one tap on Saved that makes a real list
   (a collection) on the same page. Decided 15 Oct; the fake Share-list sheet
   it replaces is already gone (v0.99.13).
3. **A WhatsApp template for recommendations** (6 Dec, v0.107.2). `send-rec`
   emails a friend not on Trustnet today; for one added by WhatsApp it needs a
   Meta-approved template, created by dan in WhatsApp Manager: name
   `trustnet_rec_v1`, language **English (`en`, not en_US - the sender asks
   for `en`)**, three body parameters in this order: who, what · where, the
   invitation link. When Meta approves it, set the Supabase secret
   `WA_REC_TEMPLATE=trustnet_rec_v1`; nothing else changes. Until then those
   friends get the app's tap-to-send button. **APPROVED by Meta (Active,
   seen 13 Dec 2026) and `WA_REC_TEMPLATE=trustnet_rec_v1` SET the same day**
   - `send-rec` reads it on every send, no redeploy. Not yet seen arriving on
   a real phone. Submitted by dan 10 Dec 2026, category MARKETING (the friend did not ask for
   it and it invites them to join - Meta moves such a "Utility" template to
   Marketing anyway), no header, footer or buttons (the link is `{{3}}` in
   the body, where `send-rec` puts it). Body as submitted - Meta refuses a
   body that STARTS OR ENDS with a variable, hence the first and last lines:
   "Hi! {{1}} recommends {{2}} for you. / To see it and join them on
   Trustnet, open your personal invitation: {{3}} / Trustnet -
   recommendations from people you trust." Marketing messages count against
   Meta's per-person limit, so one may now and then not be delivered; the
   send is accepted and fails later, which `send-rec` does not see. Do NOT
   set the secret before the template is Active: every WhatsApp send would
   be refused (the app would still fall back to its tap-to-send button)
