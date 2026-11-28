-- A full rental (owner, 2026-11-28): a hall rental can be "full", and then no
-- private lesson may be set or moved into that hall at that time, like a group
-- class or a master class. An ordinary rental still only warns.
-- hall_check() names a full rental 'rental_full' so the screens can stop first.
-- ASCII only.

alter table public.rentals add column full_hall boolean not null default false;

create or replace function public.hall_check(d date, t time, mins int, h text, skip uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t2 time := t + make_interval(mins => mins);
begin
  if not (public.is_staff() or public.my_trainer_id() is not null) then raise exception 'staff or trainers only'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'start') from (
    select jsonb_build_object('kind', 'group', 'title', g.group_name, 'trainer', coalesce(tr.full_name, ''), 'start', to_char(g.start_time, 'HH24:MI'), 'end', to_char(g.start_time + make_interval(mins => g.minutes), 'HH24:MI')) as x
    from public.group_classes_between(d, d) g left join public.trainers tr on tr.id = g.trainer_id
    where g.on_date = d and not g.cancelled and g.hall = h and g.start_time < t2 and t < g.start_time + make_interval(mins => g.minutes)
    union all
    select jsonb_build_object('kind', 'event', 'title', e.title, 'trainer', coalesce(tr.full_name, ''), 'start', to_char(e.start_time, 'HH24:MI'), 'end', to_char(e.start_time + make_interval(mins => e.minutes), 'HH24:MI'))
    from public.events e left join public.trainers tr on tr.id = e.trainer_id
    where e.held_on = d and e.hall = h and e.start_time < t2 and t < e.start_time + make_interval(mins => e.minutes)
    union all
    select jsonb_build_object('kind', 'lesson', 'title', '', 'trainer', tr.full_name, 'start', to_char(l.start_time, 'HH24:MI'), 'end', to_char(l.start_time + make_interval(mins => l.minutes), 'HH24:MI'))
    from public.lessons l join public.trainers tr on tr.id = l.trainer_id
    where l.held_on = d and l.hall = h and l.id is distinct from skip and l.status in ('planned', 'requested', 'done', 'no_show', 'late_cancel')
      and l.start_time is not null and l.start_time < t2 and t < l.start_time + make_interval(mins => l.minutes)
    union all
    select jsonb_build_object('kind', case when r.full_hall then 'rental_full' else 'rental' end, 'title', '', 'trainer', '', 'start', to_char(r.start_time, 'HH24:MI'), 'end', to_char(r.start_time + make_interval(mins => r.minutes), 'HH24:MI'))
    from public.rentals r
    where r.held_on = d and r.hall = h and r.start_time < t2 and t < r.start_time + make_interval(mins => r.minutes)
  ) q), '[]');
end $$;

create or replace function public.lessons_hall_free() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status not in ('planned', 'requested') or new.start_time is null or new.hall = '' then return new; end if;
  if tg_op = 'UPDATE' and (new.held_on, new.start_time, new.minutes, new.hall) is not distinct from (old.held_on, old.start_time, old.minutes, old.hall) then
    return new;
  end if;
  if exists (
    select 1 from public.group_classes_between(new.held_on, new.held_on) g
    where g.on_date = new.held_on and not g.cancelled and g.hall = new.hall
      and g.start_time < new.start_time + make_interval(mins => new.minutes)
      and new.start_time < g.start_time + make_interval(mins => g.minutes)
  ) then
    raise exception 'the hall has a group class at that time';
  end if;
  if exists (
    select 1 from public.events e
    where e.held_on = new.held_on and e.hall = new.hall
      and e.start_time < new.start_time + make_interval(mins => new.minutes)
      and new.start_time < e.start_time + make_interval(mins => e.minutes)
  ) then
    raise exception 'the hall has a master class at that time';
  end if;
  if exists (
    select 1 from public.rentals r
    where r.full_hall and r.held_on = new.held_on and r.hall = new.hall
      and r.start_time < new.start_time + make_interval(mins => new.minutes)
      and new.start_time < r.start_time + make_interval(mins => r.minutes)
  ) then
    raise exception 'the hall is fully rented at that time';
  end if;
  return new;
end $$;
