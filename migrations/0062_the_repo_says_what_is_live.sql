-- 0062 · The repo says what is live.
--
-- Known broken #2 and #5, as far as the DATABASE goes. On 11 Nov 2026 every
-- live function in public was compared with the LAST definition of it in
-- supabase/migrations (0001-0042) and migrations (0041 on), the way the
-- database takes them. 42 of 57 matched. Nine more differed only in comments
-- (comments written after a statement was applied, or a dash garbled inside a
-- comment). What remained, recorded or repaired here:
--
-- 1. THE MISSING 0044. CLAUDE.md said its statements were applied and its file
--    existed nowhere. They are these: the five identity functions of 0041 run
--    SECURITY DEFINER with search_path = public, pg_temp, and 0041 declares
--    neither. Statements 1-10 record that. They change nothing live.
--
-- 2. circle_accepts_kind WAS GARBLED. Every Hebrew word in its term lists
--    reached the database as mojibake (ספר stored as ×¡×¤×¨) - 0029 was applied
--    through something that re-read UTF-8 as Windows-1252 - so an item whose
--    kind is Hebrew (19 of them) could never reach "From your circles"
--    (network_feed). Statement 11 is 0029's own text, re-applied by
--    tools/apply-migration.js, which sends UTF-8. THIS one changes behaviour.
--
-- 3. THREE FUNCTIONS WITH NO SOURCE ANYWHERE: accept_invite_on_signup,
--    bump_list_views, match_user_recs. They belong to the three edge
--    functions that also have no source (accept-invite, public-list,
--    classify-rec's era); nothing in the app calls any of them. Recorded here
--    exactly as live (pg_get_functiondef), with who may run them as live after
--    0060, so the repo is true until they are removed. Statements 12-17.
--
-- Guarded by simulation_suite/live-source-live-sim.js: every live function
-- against the repo, code and SECURITY DEFINER and search_path.
--
-- Each statement stands alone and can be run again.

-- 1
alter function public.canonicals_identity_enqueue() security definer;
-- 2
alter function public.canonicals_identity_enqueue() set search_path = public, pg_temp;
-- 3
alter function public.canonicals_identity_fold() security definer;
-- 4
alter function public.canonicals_identity_fold() set search_path = public, pg_temp;
-- 5
alter function public.recs_point_at_head() security definer;
-- 6
alter function public.recs_point_at_head() set search_path = public, pg_temp;
-- 7
alter function public.resolve_fold(uuid, boolean, uuid) security definer;
-- 8
alter function public.resolve_fold(uuid, boolean, uuid) set search_path = public, pg_temp;
-- 9
alter function public.unmerge(uuid, uuid) security definer;
-- 10
alter function public.unmerge(uuid, uuid) set search_path = public, pg_temp;

-- 11 · 0029's circle_accepts_kind, verbatim - this time it arrives as UTF-8
create or replace function public.circle_accepts_kind(p_circle uuid, p_kind text)
returns boolean language plpgsql stable as $$
declare r record;
begin
  if p_kind is null or btrim(p_kind) = '' then return false; end if;
  for r in select interest, terms, is_custom from public.circle_interests
           where circle_id = p_circle and source = 'confirmed'
  loop
    if r.is_custom then
      if exists (select 1 from unnest(r.terms) t where public.kind_has_term(p_kind, t)) then
        return true;
      end if;
    else
      if exists (select 1 from unnest(
           case r.interest
             when 'book'        then array['novel','book','novella','memoir','biography','textbook','cookbook','ספר','רומן']
             when 'ski'         then array['ski resort','ski area','ski touring boot','ski boot','ski','skis','מסלול סקי','סקי']
             when 'restaurant'  then array['restaurant','bistro','eatery','diner','steakhouse','pizzeria','מסעדה','פיצריה']
             when 'bar'         then array['bar','pub','cocktail bar','wine bar','בר']
             when 'cafe'        then array['cafe','coffee shop','coffeehouse','bakery','patisserie','בית קפה','מאפיה']
             when 'hotel'       then array['hotel','guesthouse','hostel','lodge','bed and breakfast','מלון','אכסניה']
             when 'destination' then array['island','city','town','region','beach','national park','landmark','monument','museum','gallery','אי','עיר','מוזיאון','ski resort','ski area']
             when 'doctor'      then array['doctor','dermatologist','physician','dentist','clinic','surgeon','רופא','רופאה','מרפאה']
             when 'tradesperson' then array['plumber','electrician','handyman','technician','contractor','painter','framer','air conditioning','שיפוצניק','חשמלאי','טכנאי','מסגר']
             when 'shop'        then array['butcher','grocer','market','store','shop','boutique','חנות','קצביה','סופר']
             when 'product'     then array['grill','gas grill','appliance','equipment','gear','device','machine','מכשיר','ציוד']
             when 'service'     then array['babysitter','nanny','cleaner','tutor','dog sitter','accountant','lawyer','בייביסיטר','מטפלת','מנקה']
             else array[]::text[]
           end) t where public.kind_has_term(p_kind, t)) then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$;

-- 12 · as live; nothing calls it (the accept-invite function, retired)
CREATE OR REPLACE FUNCTION public.accept_invite_on_signup(p_user_id uuid, p_invite_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
declare
  v_invite record;
begin
  select * into v_invite from public.invites
    where invite_token = p_invite_token and accepted = false;
  if not found then
    return jsonb_build_object('accepted', false);
  end if;

  update public.invites
    set accepted = true, accepted_user_id = p_user_id
    where id = v_invite.id;

  -- link the inviter's member row that points at this contact, if present
  if v_invite.member_id is not null then
    update public.members
      set linked_user_id = p_user_id
      where id = v_invite.member_id and linked_user_id is null;
  end if;

  -- notify the inviter that their invite converted
  insert into public.notifications (user_id, type, title, body, actor_name)
  values (
    v_invite.inviter_id, 'invite_accepted',
    coalesce(v_invite.inviter_name, 'Someone') || ' — your invite was accepted',
    'A contact you invited has joined Trustnet.',
    null
  );

  return jsonb_build_object(
    'accepted', true,
    'inviter_id', v_invite.inviter_id,
    'inviter_name', v_invite.inviter_name,
    'circle_id', v_invite.circle_id,
    'circle_name', v_invite.circle_name,
    'invite_type', v_invite.invite_type
  );
end;
$function$;

-- 13 · 0060 closed it; recorded so a fresh database is closed too
revoke execute on function public.accept_invite_on_signup(uuid, text) from public, anon, authenticated;

-- 14 · as live; called only by the public-list function, which nothing calls
CREATE OR REPLACE FUNCTION public.bump_list_views(p_list_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
begin
  update public.public_lists set view_count = view_count + 1 where id = p_list_id;
end;
$function$;

-- 15 · as live; build-sheet stopped using it (library_recall.ts says when)
CREATE OR REPLACE FUNCTION public.match_user_recs(p_user uuid, p_embedding vector, p_limit integer DEFAULT 12)
 RETURNS TABLE(rec_id uuid, canonical_id uuid, similarity double precision)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.id, r.canonical_id,
         1 - (cn.embedding <=> p_embedding) as similarity
  from public.recommendations r
  join public.canonicals cn on cn.id = r.canonical_id
  where r.owner_id = p_user
    and cn.embedding is not null
  order by cn.embedding <=> p_embedding
  limit p_limit
$function$;

-- 16 · as live: the server only
revoke execute on function public.match_user_recs(uuid, vector, integer) from public, anon, authenticated;

-- 17
grant execute on function public.match_user_recs(uuid, vector, integer) to service_role;
