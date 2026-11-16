# Retired edge functions

Three functions that ran on the project with no source in this repo (CLAUDE.md,
Known broken #5). Deleted from Supabase on 16 Nov 2026 (dan: "yes"), after
their code was downloaded with `supabase functions download` and kept here,
each beside the `_shared` files it was built with.

This folder is OUTSIDE `supabase/functions/`, so the deploy workflow (which
publishes every folder in `supabase/functions/`) never puts them back.

| Function | Deployed | What it did | Why it went |
|---|---|---|---|
| `accept-invite` | v24, 3 Jul 2026 | The first invitation system: marked a row of `invites` accepted, linked the inviter's member row, told the inviter | Replaced by circle invite links and join codes (0033, 0058) and personal invitations (0059). `invites` had 0 rows. |
| `classify-rec` | v34, 3 Aug 2026 | The old AI step: given any item id, asked OpenAI for a type, tags and an embedding and wrote them onto the SHARED item | Replaced by the librarian in v0.36.0 (4 Aug). Still held the OpenAI key; any signed-in person could have it rewrite any item, for everyone, at our cost. |
| `public-list` | v24, 3 Jul 2026 | Public lists at `/u/<handle>/<list>`, readable signed out | Replaced by shared lists (`collection.html`). `public_lists` had 0 rows and no user had a handle. |

Nothing in the app or in any other function called them (checked 11 Nov). Their
database functions - `accept_invite_on_signup`, `bump_list_views`,
`match_user_recs` - were recorded as they were live in migration 0062 and
dropped in 0063.

To bring one back: copy `<name>/<name>` and `<name>/_shared` into a
`supabase/functions` tree (the import `../_shared/utils.ts` then resolves),
recreate its database function from 0062, and deploy it with
`supabase functions deploy <name> --project-ref kgsdtfrcyjrxeyqqxoic --use-api`
(add `--no-verify-jwt` for `public-list`, which was public).
