-- 0064 · a place's Google id (v0.105.0)
--
-- dan, 29 Nov 2026: "fix the id". A place in Trustnet was a name and a town in
-- free text, so two places with one name could not be told apart; and the
-- enricher replaced what the person typed with Google's name and address,
-- which Google's terms do not allow keeping. From v0.105.0 the enricher keeps
-- only Google's id for the place, which those terms allow storing, and the add
-- flow can set it from the person's own pick.
--
-- NOT UNIQUE. Duplicates of one place exist today, and folding them is identity
-- work that is deliberately not armed (CLAUDE.md, Known broken #4). The index
-- makes "is this place already saved?" a lookup.
--
-- Run each numbered statement on its own; each is idempotent.

-- 1
alter table public.canonicals add column if not exists google_place_id text;

-- 2
create index if not exists canonicals_google_place_id_idx
  on public.canonicals (google_place_id) where google_place_id is not null;
