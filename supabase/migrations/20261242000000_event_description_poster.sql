-- Master class: description (he/ru/en), poster, place (when not the studio), form colours (owner, 2026-12-17).
-- ASCII only.
alter table public.events
  add column description jsonb not null default '{}',
  add column poster text,
  add column poster_path text,
  add column place text not null default '',
  add column colors jsonb not null default '{}',
  add constraint events_colors_hex check (
    (colors ->> 'accent' is null or colors ->> 'accent' ~ '^#[0-9a-fA-F]{6}$')
    and (colors ->> 'background' is null or colors ->> 'background' ~ '^#[0-9a-fA-F]{6}$'));

create or replace function public.public_event(eid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes,
    'hall', e.hall, 'trainer', t.full_name, 'fields', e.signup_fields, 'pairs', e.pairs,
    'price', public.event_price(e, false), 'client_price', public.event_price(e, true),
    'early_until', case when e.early_off > 0 and e.early_until >= (now() at time zone 'Asia/Jerusalem')::date then e.early_until end,
    'signup_until', e.signup_until,
    'places_left', case when e.capacity is not null then greatest(0, e.capacity - (select count(*) from public.entries x where x.event_id = e.id)) end,
    'state', public.event_state(e),
    'description', e.description, 'poster', e.poster, 'place', e.place, 'colors', e.colors
  )
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.id = eid and (e.public_signup or (e.in_app and public.family_approved()));
$$;

create or replace function public.family_events() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes, 'hall', e.hall,
    'trainer', t.full_name, 'price', public.event_price(e, true), 'state', public.event_state(e),
    'places_left', case when e.capacity is not null then greatest(0, e.capacity - (select count(*) from public.entries x where x.event_id = e.id)) end,
    'description', e.description, 'poster', e.poster, 'place', e.place,
    'mine', (select coalesce(jsonb_agg(x.student_id), '[]') from public.entries x where x.event_id = e.id and x.student_id in (select public.my_students()))
  ) order by e.held_on, e.start_time), '[]')
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.in_app and e.held_on >= (now() at time zone 'Asia/Jerusalem')::date and public.family_approved();
$$;
