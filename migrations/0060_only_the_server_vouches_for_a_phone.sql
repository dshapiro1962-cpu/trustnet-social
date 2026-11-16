-- 0060 · Only the server vouches for a phone, or an email.
--
-- A FUNCTION NOBODY GRANTS IS STILL CALLABLE BY EVERYONE. Postgres gives
-- EXECUTE to PUBLIC on every new function, and Supabase's default privileges
-- add anon and authenticated. 0058 wrote `grant execute ... to service_role`
-- for record_invite_claim and believed that was the whole list of callers;
-- codeless-sim.js checked exactly that belief (no grant in the file) and so
-- passed for the wrong reason. The list was never closed. Closed here, with
-- REVOKE, which is the only thing that closes it.
--
-- record_invite_claim is the step that says "this number sent the code". Its
-- one legitimate caller is the WhatsApp webhook, which acts only on a message
-- Meta signed and calls it with the server key. Nothing else may.
--
-- The same mistake, found in the same pass (11 Nov 2026):
--   accept_invite_on_signup, resolve_fold, unmerge - callable signed out, no
--     check of the caller, and nothing calls them (the first only from the
--     accept-invite function, with the server key).
--   link_member_on_signup - took the user, the email and the phone from its
--     ARGUMENTS. It now takes the person from the session (link_me, below)
--     and ignores what it is handed; the app passes its own id and email
--     today, so nothing in the app has to change, and a page cached from
--     before this keeps working.
--   users.email - written by the profile save and read as identity by five
--     functions (link_member, member_identity, refresh_member_links,
--     resolve_contact, resolve_contacts). 0057 made the PHONE the server's;
--     the email is now held to the address you signed in with. On 11 Nov all
--     26 rows already equal it, so this refuses nothing that exists.
--
-- Guarded by simulation_suite/who-may-call-live-sim.js (real database, rolled
-- back; --old restores simulation_suite/fn-pre-0060/ and must fail).
--
-- Each statement stands alone and can be run again.

-- 1 · record_invite_claim: the server only
revoke execute on function public.record_invite_claim(text, text, text) from public, anon, authenticated;

-- 2 · ...and the old two-argument form, which passes straight to it
revoke execute on function public.record_invite_claim(text, text) from public, anon, authenticated;

-- 3
grant execute on function public.record_invite_claim(text, text, text) to service_role;

-- 4
grant execute on function public.record_invite_claim(text, text) to service_role;

-- 5 · the three nobody signed in or out should reach
revoke execute on function public.accept_invite_on_signup(uuid, text) from public, anon, authenticated;

-- 6
revoke execute on function public.resolve_fold(uuid, boolean, uuid) from public, anon, authenticated;

-- 7
revoke execute on function public.unmerge(uuid, uuid) from public, anon, authenticated;

-- 8 · link_me: link the signed-in person to every circle that already has
-- them, by the number the server holds for them or the address they signed in
-- with. Run on every app load (v0.104.5), so someone a friend added before
-- they joined is linked the next time THEY open the app, not only when the
-- friend next opens that circle (Known broken #11). Same matching as
-- refresh_member_links. Returns how many it linked.
create or replace function public.link_me()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid   uuid := auth.uid();
  v_email text;
  v_pkey  text;
  v_n     integer := 0;
  r       record;
begin
  if v_uid is null then return 0; end if;
  -- auth.users, never public.users: the sign-in address, not a profile field
  select lower(btrim(email)) into v_email from auth.users where id = v_uid;
  -- users.phone is written only by the server (0057)
  select phone_key into v_pkey from public.users where id = v_uid;
  for r in
    select m.id as member_id, m.circle_id, c.name as circle_name, u.name as owner_name
      from public.members m
      join public.circles c on c.id = m.circle_id
      join public.users u on u.id = m.owner_id
     where m.linked_user_id is null
       and m.owner_id <> v_uid
       and ((m.contact_method = 'whatsapp' and v_pkey is not null and m.contact_key = v_pkey)
         or (m.contact_method = 'email' and v_email is not null and v_email <> ''
             and v_email not like '%@wa.trustnet.local'   -- internal, as trg_member_identity
             and m.contact_key = v_email))
  loop
    update public.members set linked_user_id = v_uid
     where id = r.member_id and linked_user_id is null;
    if found then
      v_n := v_n + 1;
      insert into public.notifications (user_id, type, title, body, circle_id, actor_name)
      values (v_uid, 'reciprocal',
              r.owner_name || ' has you in their ' || r.circle_name || ' circle',
              'You may receive occasional recommendation requests from ' || r.owner_name || '.',
              r.circle_id, r.owner_name);
    end if;
  end loop;
  return v_n;
end;
$function$;

-- 9
revoke execute on function public.link_me() from public, anon;

-- 10
grant execute on function public.link_me() to authenticated, service_role;

-- 11 · the old name, kept for pages cached before v0.104.5. Its arguments
-- are IGNORED: who is linked comes from the session, never from the caller.
create or replace function public.link_member_on_signup(p_user_id uuid, p_email text, p_phone text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  perform public.link_me();
end;
$function$;

-- 12
revoke execute on function public.link_member_on_signup(uuid, text, text) from public, anon;

-- 13
grant execute on function public.link_member_on_signup(uuid, text, text) to authenticated, service_role;

-- 14 · users.email is the address you signed in with. Same shape as 0057's
-- phone trigger: NOT security definer, so current_user is the caller's role.
-- auth.email() is the address in the caller's own token. Saving a profile
-- with the email unchanged still works; so does clearing it.
create or replace function public.users_email_is_the_signin_email()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user in ('authenticated', 'anon')
     and new.email is not null
     and lower(btrim(new.email)) is distinct from lower(btrim(coalesce(auth.email(), '')))
     and (tg_op = 'INSERT' or new.email is distinct from old.email) then
    raise exception 'users.email is the address you signed in with'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

-- 15
create or replace trigger trg_users_email_is_signin
  before insert or update on public.users
  for each row execute function public.users_email_is_the_signin_email();
