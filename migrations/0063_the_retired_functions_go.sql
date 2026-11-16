-- 0063 · The three retired functions' database halves go.
--
-- Known broken #5. accept-invite, classify-rec and public-list were deleted
-- from the project on 16 Nov 2026 (dan: "yes"); their code is kept in
-- supabase/retired-functions/ with a README. These were their database
-- functions, recorded exactly as they were live in 0062, so any of them can be
-- recreated from there. Nothing else in the database or the app calls them
-- (checked 11 Nov: no caller in any function body, page or edge function).
--
--   accept_invite_on_signup  accept-invite; the `invites` table it reads has 0 rows
--   bump_list_views          public-list; `public_lists` has 0 rows
--   match_user_recs          build-sheet's old recall, replaced (library_recall.ts)
--
-- The two empty tables stay: nobody asked about them.
--
-- Each statement stands alone and can be run again.

-- 1
drop function if exists public.accept_invite_on_signup(uuid, text);

-- 2
drop function if exists public.bump_list_views(uuid);

-- 3
drop function if exists public.match_user_recs(uuid, vector, integer);
