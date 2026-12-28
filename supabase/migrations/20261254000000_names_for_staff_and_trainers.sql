-- Names on the timetable only for a signed-in owner, admin or trainer (owner, 2026-12-24).
-- Everyone else - a visitor, the site build, a family's login - gets "Private lesson" and a
-- rental's title or "Rental", and nothing whose title starts with "(?)" (not settled yet).
-- A login alone is not enough: anyone can create one.
-- ASCII only.

-- Not settled yet: any of the titles starts with "(?)".
create function public.tentative(title text, titles jsonb default '{}') returns boolean
language sql immutable set search_path = '' as $$
  select ltrim(title) like '(?)%' or exists (select 1 from jsonb_each_text(titles) x where ltrim(x.value) like '(?)%');
$$;
revoke all on function public.tentative(text, jsonb) from public, anon, authenticated;

create or replace function public.site_timetable(d1 date, d2 date) returns table (
  on_date date, start_time time, minutes int, kind text, title text, trainer text, hall text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  named boolean := public.is_staff() or public.has_role('trainer');
begin
  if d2 < d1 or d2 - d1 > 70 then raise exception 'at most ten weeks at a time'; end if;
  return query
    select g.on_date, g.start_time, g.minutes, 'class'::text, g.group_name, coalesce(t.full_name, ''), g.hall
    from public.group_classes_between(d1, d2) g left join public.trainers t on t.id = g.trainer_id
    where g.on_date between d1 and d2 and not g.cancelled
    union all
    select e.held_on, e.start_time, e.minutes, 'event', e.title, coalesce(t.full_name, ''), e.hall
    from public.events e left join public.trainers t on t.id = e.trainer_id
    where e.held_on between d1 and d2 and (named or not public.tentative(e.title, e.titles))
    union all
    select l.held_on, l.start_time, l.minutes, 'private',
      case when named then coalesce(nullif(concat_ws(' - ',
        (select string_agg(split_part(trim(coalesce(nullif(trim(s.full_name_en), ''), s.full_name)), ' ', 1), ' - ' order by ls.id)
           from public.lesson_students ls join public.students s on s.id = ls.student_id where ls.lesson_id = l.id),
        nullif(split_part(trim(l.guest_name), ' ', 1), '')), ''), 'Private lesson') else 'Private lesson' end,
      t.full_name, l.hall
    from public.lessons l join public.trainers t on t.id = l.trainer_id
    where l.held_on between d1 and d2 and l.start_time is not null and l.status in ('planned', 'done', 'no_show', 'late_cancel')
    union all
    select r.held_on, r.start_time, r.minutes, 'rental',
      coalesce(nullif(trim(r.title), ''), case when named then nullif(trim(r.who), '') end, 'Rental'), '', r.hall
    from public.rentals r
    where r.held_on between d1 and d2 and (named or not public.tentative(r.title))
    order by 1, 2;
end $$;

-- An event that is not settled has no sign-up page, and nobody can sign up to it.
create or replace function public.event_state(e public.events, wanted int default 1) returns text
language sql stable set search_path = '' as $$
  select case
    when public.tentative(e.title, e.titles) then 'closed'
    when e.held_on < (now() at time zone 'Asia/Jerusalem')::date or (e.signup_until is not null and now() > e.signup_until) then 'closed'
    when (select coalesce(sum(x.seats), 0) from public.entries x where x.event_id = e.id and not x.waiting) + wanted > coalesce(e.capacity, 200) then 'full'
    else 'open' end;
$$;

create or replace function public.public_event(eid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'titles', e.titles, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes,
    'hall', e.hall, 'trainer', t.full_name, 'fields', e.signup_fields, 'pairs', e.pairs,
    'price', public.event_price(e, false), 'client_price', public.event_price(e, true),
    'early_until', case when e.early_off > 0 and e.early_until >= (now() at time zone 'Asia/Jerusalem')::date then e.early_until end,
    'signup_until', e.signup_until,
    'places_left', public.event_places_left(e),
    'capacity', e.capacity,
    'in_app', e.in_app,
    'state', public.event_state(e),
    'description', e.description, 'poster', e.poster, 'place', e.place, 'colors', e.colors
  )
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.id = eid and not public.tentative(e.title, e.titles) and (e.public_signup or (e.in_app and public.family_approved()));
$$;
