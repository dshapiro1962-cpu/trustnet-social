-- As it was live on 11 Nov 2026, before 0060 (pg_get_functiondef).
CREATE OR REPLACE FUNCTION public.link_member_on_signup(p_user_id uuid, p_email text, p_phone text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
declare
  r record;
begin
  for r in
    select m.id as member_id, m.owner_id, m.circle_id, c.name as circle_name, u.name as owner_name
    from public.members m
    join public.circles c on c.id = m.circle_id
    join public.users u on u.id = m.owner_id
    where m.linked_user_id is null
      and (
        (p_email is not null and lower(m.contact_value) = lower(p_email)) or
        (p_phone is not null and m.contact_value = p_phone)
      )
  loop
    update public.members set linked_user_id = p_user_id where id = r.member_id;

    insert into public.notifications (user_id, type, title, body, circle_id, actor_name)
    values (
      p_user_id, 'reciprocal',
      r.owner_name || ' has you in their ' || r.circle_name || ' circle',
      'You may receive occasional recommendation requests from ' || r.owner_name || '.',
      r.circle_id, r.owner_name
    );
  end loop;
end;
$function$
;
