# The whole-app audit

Written 8 Nov 2026, after dan found Needs filing had "no way back" the day
after a shared list had none, and asked for "a thorough analysis and test for
every screen and function ... so we dont have to patch all the time".

These scripts run the REAL app in Chrome at 390x844, with Supabase stubbed and
every request recorded. They are slow on purpose: each control is pressed on
a freshly opened app, so one press can never leave state behind for the next.

| Script | What it does | Time |
|---|---|---|
| `walk.js views` / `walk.js modals` | presses EVERY control on 18 screens / 20 sheets and records what happened: an error, covered, a new window, a sheet, a screen, sent to the server, or nothing; flags no way out, cut off at the edge, a toggle whose off-switch is unreachable | about 30 + 25 min |
| `typing.js` | types what a person would into every text box and records whether the screen answered | about 5 min |
| `flows.js` | six whole tasks start to finish: file from Needs filing, edit, delete, new circle and a friend, a new list, your profile | about 2 min |

Results land here as `results-*.json` and pictures of anything flagged in
`shots/` (both ignored by git). `ONLY=Saved node walk.js views` walks a subset.

Two switches, for any of the scripts:

- `LIVE=1` loads the pages from trustnetsocial.com as Netlify serves them.
  Supabase stays stubbed, so no real account is used and nothing is written.
  First run 8 Nov on v0.104.4: no errors, nothing cut off, 24 of 24 task steps.
- `AUDIT_INDEX=<file>` serves that file as the app in place of
  `web/index.html` (with a version.json that matches it), to run a check
  against a baseline where it must fail:
  `AUDIT_INDEX=../pre-v0.104.3/index.html node flows.js` fails the two
  Needs filing way-out steps.

`../every-control-sim.js` is the part of this fast enough for every push.

## Traps that made a false failure first

- Every save starts `if (!CURRENT_UID) return;`. The seed must set
  `CURRENT_UID`, or saves are skipped silently and look broken.
- `resolve_contact` must answer a row (`[{state:'new'}]`), or Add friend
  stops with "resolve_contact returned nothing".
- `AppState` is a top-level `const`, not `window.AppState`.
- Ticking a checkbox, or pressing the option already chosen, changes no HTML:
  "nothing happened" is then correct.
- Controls behind an open sheet are covered by design, and a person cannot
  press them.
- A sheet opened directly can show a state the app never reaches (the invite
  link sheet's "Link not ready" exists only before the link does).
- Fields folded behind "+ Rating and tags" or "+ Limit to a place" show as
  covered to `typing.js`; a person opens the fold first.
- `flows.js` looked for the tray by `[class*="triage"]`, but it is
  `#triage-tray`, so for its first runs it never saw the tray's Done and
  passed on the switch alone. Fixed, it then measured the Done as "the
  switch": both carry `data-action="toggle-lib-tray"` and the Done comes
  first. A selector that matches two things measures the first; the switch
  is now `.filter-chip[...]`, and removing only the Done fails only the Done.
