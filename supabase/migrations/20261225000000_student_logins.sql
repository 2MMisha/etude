-- A student's own login to the app (owner, 2026-11-28, option B): the account
-- holder invites a student of the family from the family account; the student
-- opens the link, makes a login (email + password) and it is linked to that
-- student. A student login sees only that student: their own schedule, their
-- own lesson notifications, their own forms. No payments, nothing of the
-- family to change. The holder sees who has access and can switch it off.
--   * students.user_id: the student's own login (one login, one student).
--   * students.invite_token: the open invitation, used once.
--   * family_invite(sid) / family_revoke(sid): the holder, for a student of
--     their approved family (not the holder's own student record).
--   * accept_invite(tok): the signed-in login takes the invitation.
--   * my_students(): the students the caller may see - a holder's whole
--     family, or a student login's own student. family_schedule uses it.
--   * member_me(): what a student login is (null for anyone else).
--   * family_approved() is true for a student login of an approved family too
--     (prices and birthdays in the app); push_families also reaches students.
-- ASCII only.

alter table public.students
  add column user_id uuid unique references auth.users (id) on delete set null,
  add column invite_token uuid unique;

create or replace function public.family_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select approved from public.clients where user_id = (select auth.uid())), false)
    or exists (select 1 from public.students s join public.clients c on c.id = s.client_id
               where s.user_id = (select auth.uid()) and not s.archived and c.approved and not c.archived);
$$;

create function public.my_students() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.students s join public.clients c on c.id = s.client_id
  where not s.archived and c.approved and not c.archived
    and (c.user_id = (select auth.uid()) or s.user_id = (select auth.uid()));
$$;

create function public.member_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'full_name', s.full_name, 'full_name_en', s.full_name_en, 'birth_date', s.birth_date,
    'token', s.form_token, 'needed', public.forms_needed(s), 'forms', public.form_states(s.id), 'kind', s.kind,
    'pdf', s.forms_pdf <> '', 'family', c.full_name, 'family_en', c.full_name_en)
  from public.students s join public.clients c on c.id = s.client_id
  where s.user_id = (select auth.uid()) and not s.archived and c.approved and not c.archived;
$$;

create function public.family_invite(sid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tok uuid;
begin
  if not exists (select 1 from public.students s join public.clients c on c.id = s.client_id
                 where s.id = sid and c.id = public.my_family() and c.approved and not s.archived) then
    raise exception 'not a student of your family';
  end if;
  if exists (select 1 from public.students where id = sid and is_holder) then raise exception 'this is your own record'; end if;
  if exists (select 1 from public.students where id = sid and user_id is not null) then raise exception 'this student already has access'; end if;
  update public.students set invite_token = coalesce(invite_token, gen_random_uuid()) where id = sid returning invite_token into tok;
  return tok;
end $$;

create function public.family_revoke(sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.students s where s.id = sid and s.client_id = public.my_family()) then
    raise exception 'not a student of your family';
  end if;
  update public.students set user_id = null, invite_token = null where id = sid;
end $$;

create function public.accept_invite(tok uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if (select auth.uid()) is null then raise exception 'sign in first'; end if;
  if exists (select 1 from public.students where user_id = (select auth.uid())) then raise exception 'this login already belongs to a student'; end if;
  if exists (select 1 from public.clients where user_id = (select auth.uid())) then raise exception 'this login is a family account; use another email'; end if;
  update public.students s set user_id = (select auth.uid()), invite_token = null
  from public.clients c
  where s.invite_token = tok and s.user_id is null and c.id = s.client_id and c.approved and not s.archived
  returning s.id into sid;
  if sid is null then raise exception 'this invitation is not valid any more'; end if;
  return public.member_me();
end $$;

-- The holder's account lists who has access and the open invitation.
create or replace function public.family_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when c.id is null then null else jsonb_build_object(
    'approved', c.approved,
    'holder', jsonb_build_object('full_name', c.full_name, 'full_name_en', c.full_name_en, 'phone', c.phone, 'email', c.email,
      'birth_date', c.birth_date, 'address', c.address, 'relation', c.relation),
    'students', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'full_name', s.full_name, 'full_name_en', s.full_name_en, 'birth_date', s.birth_date, 'phone', s.phone,
        'email', s.email, 'address', s.address, 'id_number', s.id_number, 'relation', s.relation, 'is_holder', s.is_holder,
        'token', s.form_token, 'needed', public.forms_needed(s), 'forms', public.form_states(s.id),
        'kind', s.kind, 'pdf', s.forms_pdf <> '',
        'member', s.user_id is not null, 'invite', s.invite_token)
        order by s.created_at)
      from public.students s where s.client_id = c.id and not s.archived and c.approved), '[]'))
  end
  from (select 1) x left join public.clients c on c.id = public.my_family();
$$;

-- The schedule: what is "mine" is the caller's students (the family, or the one student).
create or replace function public.family_schedule(d1 date, d2 date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  mine uuid[] := array(select public.my_students());
begin
  if cardinality(mine) = 0 then return '[]'; end if;
  if d2 < d1 or d2 - d1 > 62 then raise exception 'at most two months at a time'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'on_date', x ->> 'start') from (
    select jsonb_build_object(
      'kind', 'class', 'title', g.group_name, 'on_date', g.on_date, 'start', to_char(g.start_time, 'HH24:MI'), 'minutes', g.minutes,
      'hall', g.hall, 'trainer', t.full_name, 'changed', g.changed, 'cancelled', g.cancelled,
      'mine', exists (select 1 from public.enrollments e where public.in_group(e.group_id, g.group_id) and e.student_id = any (mine))) as x
    from public.group_classes_between(d1, d2) g
    left join public.trainers t on t.id = g.trainer_id
    where g.on_date between d1 and d2
    union all
    select jsonb_build_object(
      'kind', 'event', 'title', e.title, 'on_date', e.held_on, 'start', to_char(e.start_time, 'HH24:MI'), 'minutes', e.minutes,
      'hall', e.hall, 'trainer', t.full_name, 'changed', false, 'cancelled', false,
      'mine', exists (select 1 from public.entries n where n.event_id = e.id and n.student_id = any (mine)))
    from public.events e left join public.trainers t on t.id = e.trainer_id
    where e.held_on between d1 and d2
    union all
    select jsonb_build_object(
      'kind', 'lesson', 'title', (select string_agg(s.full_name, ', ' order by s.full_name) from public.lesson_students ls
                                  join public.students s on s.id = ls.student_id where ls.lesson_id = l.id and s.id = any (mine)),
      'on_date', l.held_on, 'start', to_char(l.start_time, 'HH24:MI'), 'minutes', l.minutes,
      'hall', l.hall, 'trainer', t.full_name, 'changed', false, 'cancelled', l.status in ('cancelled', 'late_cancel'), 'mine', true)
    from public.lessons l join public.trainers t on t.id = l.trainer_id
    where l.held_on between d1 and d2 and l.start_time is not null and l.status <> 'requested'
      and exists (select 1 from public.lesson_students ls where ls.lesson_id = l.id and ls.student_id = any (mine))
  ) q), '[]');
end $$;

-- Lesson and class notifications reach the student's own login too, in the family's language.
create or replace function public.push_families(student_ids uuid[], msg jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare g record;
begin
  for g in
    select x.lang, array_agg(distinct x.uid) as users from (
      select c.lang, c.user_id as uid
      from public.students s join public.clients c on c.id = s.client_id
      where s.id = any (student_ids) and c.user_id is not null and c.approved and not c.archived
      union
      select c.lang, s.user_id
      from public.students s join public.clients c on c.id = s.client_id
      where s.id = any (student_ids) and s.user_id is not null and not s.archived and c.approved and not c.archived
    ) x
    group by x.lang
  loop
    perform public.push_users(g.users, g.lang, msg -> g.lang ->> 0, msg -> g.lang ->> 1, 'https://etude.ristar.co/student/#schedule');
  end loop;
end $$;

revoke all on function public.my_students(), public.member_me(), public.family_invite(uuid), public.family_revoke(uuid), public.accept_invite(uuid) from public, anon;
grant execute on function public.my_students(), public.member_me(), public.family_invite(uuid), public.family_revoke(uuid), public.accept_invite(uuid) to authenticated;
