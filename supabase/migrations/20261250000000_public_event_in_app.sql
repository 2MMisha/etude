-- The sign-up page fills in from a family's account only for events shown in the students' app
-- (owner, 2026-12-22), so it has to know that. ASCII only.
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
  where e.id = eid and (e.public_signup or (e.in_app and public.family_approved()));
$$;
