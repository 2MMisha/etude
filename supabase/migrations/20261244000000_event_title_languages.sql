-- Master class: title in Hebrew / Russian / English (owner, 2026-12-17). events.title stays the main title.
alter table public.events add column titles jsonb not null default '{}';

create function public.events_main_title() returns trigger language plpgsql set search_path = '' as $$
begin
  if btrim(coalesce(new.title, '')) = '' then
    new.title := coalesce(nullif(btrim(new.titles ->> 'he'), ''), nullif(btrim(new.titles ->> 'ru'), ''), nullif(btrim(new.titles ->> 'en'), ''), '');
  end if;
  return new;
end $$;
revoke all on function public.events_main_title() from public;
create trigger events_main_title before insert or update on public.events
  for each row execute function public.events_main_title();

create or replace function public.event_msg(kind text, e public.events) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  w text := to_char(e.held_on, 'DD.MM') || ' ' || to_char(e.start_time, 'HH24:MI');
  h text := to_char(e.start_time, 'HH24:MI');
  ps text := coalesce(nullif(btrim(e.place), ''), nullif(btrim(coalesce(e.hall, '')), ''));
  p text := case when ps is null then '' else ', ' || ps end;
  l text := case when btrim(e.after_link) = '' then '' else ' ' || btrim(e.after_link) end;
  tpl jsonb;
  lg text;
  s text;
  out jsonb := '{}';
begin
  tpl := case kind
    when 'placed' then jsonb_build_object(
      'he', jsonb_build_array(U&'\05D4\05EA\05E4\05E0\05D4 \05DE\05E7\05D5\05DD', U&'\05D4\05D4\05E8\05E9\05DE\05D4 \05DC-{t} \05D0\05D5\05E9\05E8\05D4: {w}.'),
      'ru', jsonb_build_array(U&'\041E\0441\0432\043E\0431\043E\0434\0438\043B\043E\0441\044C \043C\0435\0441\0442\043E', U&'\0412\044B \0437\0430\043F\0438\0441\0430\043D\044B \043D\0430 \00AB{t}\00BB: {w}.'),
      'en', jsonb_build_array('A place opened', 'You''re signed up for {t}, {w}.'))
    when 'remind' then jsonb_build_object(
      'he', jsonb_build_array(U&'\05EA\05D6\05DB\05D5\05E8\05EA: {t}', U&'\05DE\05D7\05E8 \05D1\05E9\05E2\05D4 {h}{p}.'),
      'ru', jsonb_build_array(U&'\041D\0430\043F\043E\043C\0438\043D\0430\043D\0438\0435: {t}', U&'\0417\0430\0432\0442\0440\0430 \0432 {h}{p}.'),
      'en', jsonb_build_array('Reminder: {t}', 'Tomorrow at {h}{p}.'))
    when 'thanks' then jsonb_build_object(
      'he', jsonb_build_array(U&'\05EA\05D5\05D3\05D4 \05E9\05D1\05D0\05EA!', U&'\05EA\05D5\05D3\05D4 \05E9\05D4\05D2\05E2\05EA \05DC-{t}!{l}'),
      'ru', jsonb_build_array(U&'\0421\043F\0430\0441\0438\0431\043E, \0447\0442\043E \043F\0440\0438\0448\043B\0438!', U&'\0421\043F\0430\0441\0438\0431\043E, \0447\0442\043E \043F\0440\0438\0448\043B\0438 \043D\0430 \00AB{t}\00BB!{l}'),
      'en', jsonb_build_array('Thank you for coming!', 'Thank you for coming to {t}!{l}'))
    else jsonb_build_object(
      'he', jsonb_build_array(U&'\05DE\05D0\05E1\05D8\05E8 \05E7\05DC\05D0\05E1 \05D7\05D3\05E9: {t}', U&'{w}. \05D0\05E4\05E9\05E8 \05DC\05D4\05D9\05E8\05E9\05DD \05D1\05D0\05E4\05DC\05D9\05E7\05E6\05D9\05D4.'),
      'ru', jsonb_build_array(U&'\041D\043E\0432\044B\0439 \043C\0430\0441\0442\0435\0440-\043A\043B\0430\0441\0441: {t}', U&'{w}. \0417\0430\043F\0438\0441\044C \0432 \043F\0440\0438\043B\043E\0436\0435\043D\0438\0438.'),
      'en', jsonb_build_array('New master class: {t}', '{w}. Sign up in the app.')) end;
  foreach lg in array array['he', 'ru', 'en'] loop
    out := out || jsonb_build_object(lg, (
      select jsonb_agg(to_jsonb(replace(replace(replace(replace(replace(v, '{t}', coalesce(nullif(e.titles ->> lg, ''), e.title)), '{w}', w), '{h}', h), '{p}', p), '{l}', l)) order by o)
      from jsonb_array_elements_text(tpl -> lg) with ordinality as x(v, o)));
  end loop;
  return out;
end $$;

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
    'state', public.event_state(e),
    'description', e.description, 'poster', e.poster, 'place', e.place, 'colors', e.colors
  )
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.id = eid and (e.public_signup or (e.in_app and public.family_approved()));
$$;

create or replace function public.family_events() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'titles', e.titles, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes, 'hall', e.hall,
    'trainer', t.full_name, 'price', public.event_price(e, true), 'state', public.event_state(e),
    'places_left', public.event_places_left(e), 'capacity', e.capacity,
    'description', e.description, 'poster', e.poster, 'place', e.place,
    'mine', (select coalesce(jsonb_agg(x.student_id), '[]') from public.entries x where x.event_id = e.id and not x.waiting and x.student_id in (select public.my_students())),
    'waiting', (select coalesce(jsonb_agg(x.student_id), '[]') from public.entries x where x.event_id = e.id and x.waiting and x.student_id in (select public.my_students()))
  ) order by e.held_on, e.start_time), '[]')
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.in_app and e.held_on >= (now() at time zone 'Asia/Jerusalem')::date and public.family_approved();
$$;
