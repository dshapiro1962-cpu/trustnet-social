# Retired sims

Moved here on 8 Nov 2026, during the whole-app audit. Each one tested a part of
the product that dan later replaced, so it can no longer pass or fail for a
reason that matters. Each is kept here, not deleted, because it records what
was once guarded and why.

Each still starts with `require('./home-claude-paths')`. Run from this folder
it will not find that file: copy it beside the sim first if you ever need to.

| Sim | What it tested | Replaced by | Guarded now by |
|---|---|---|---|
| `onb-sim.js` | the v0.16 onboarding card: 0/3 progress ring, step locks, "Ask now" unlocked after people | the three first-run steps with arrows and no lock (v0.99.16) | `first-run-sim.js` |
| `contacts-sim.js` | `normalizeIlPhone` and the old contact picker | one phone normaliser, libphonenumber, country asked not guessed (v0.70 / v0.99.2) | `one-normaliser-sim.js`, `server-phone-sim.js` |
| `wa-signin-sim.js` | `waLoginPhoneOk` and the old WhatsApp sign-in screen | the sign-in rebuild: email first, WhatsApp second (v0.99.15) | `signin-email-first-sim.js`, `signin-account-sim.js`, `codeless-signin-sim.js` |
| `addmember-behav-sim.js` | adding a member, on the August app's start-up | the Add friends form rebuilt (v0.99.16) | `matrix-sim.js` (every member/circle combination, 26 checks), `first-run-sim.js` |

Single checks retired inside sims that still run are marked in place with
`RETIRED 8 Nov 2026` and the reason, so a reader sees what each sim no longer
claims.
