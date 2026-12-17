-- The online sign-up form of a master class / one-time event is built by staff
-- (owner, 2026-12-17): beyond the name and phone, which every sign-up needs,
-- each event has its own list of fields, each with a type and a title in
-- he/ru/en. The default list is the form as it was (email, ID number,
-- comment), so existing events keep their form.
--
-- events.signup_fields = [{key, type, required, label: {he, ru, en}, options?}]
-- type: text | textarea | number | counter | phone | email | id | date | yesno | choice
-- The answers go into entries.details under each field's key, as before.

alter table public.events add column signup_fields jsonb not null default '[
  {"key": "email", "type": "email", "required": false, "label": {"he": "אימייל", "ru": "Эл. почта", "en": "Email"}},
  {"key": "id_number", "type": "id", "required": true, "label": {"he": "מספר תעודת זהות", "ru": "Номер удостоверения личности", "en": "ID number"}},
  {"key": "comment", "type": "textarea", "required": false, "label": {"he": "הערות", "ru": "Комментарии", "en": "Comments"}}
]';
alter table public.events add constraint events_signup_fields_list
  check (jsonb_typeof(signup_fields) = 'array' and jsonb_array_length(signup_fields) <= 30);

create or replace function public.public_event(eid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes,
    'hall', e.hall, 'price', e.price, 'trainer', t.full_name, 'fields', e.signup_fields,
    'state', case
      when e.held_on < (now() at time zone 'Asia/Jerusalem')::date then 'closed'
      when (select count(*) from public.entries x where x.event_id = e.id) >= coalesce(e.capacity, 200) then 'full'
      else 'open' end
  )
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.id = eid and e.public_signup;
$$;

-- form = {name_he, name_ru, name_en, phone, <field key>: answer, ...}; a name and the phone are always required,
-- the event's fields as they say. Answers: ok | already (this phone is on the list) | full | closed | invalid | busy.
create or replace function public.public_signup(eid uuid, form jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  names text[];
  n text;
  tel text := btrim(coalesce(form ->> 'phone', ''));
  digits text := regexp_replace(tel, '\D', '', 'g');
  kept jsonb := '{}';
  f jsonb;
  k text;
  v text;
  req boolean;
  good boolean;
begin
  select * into e from public.events where id = eid and public_signup;
  if not found or e.held_on < (now() at time zone 'Asia/Jerusalem')::date then
    return 'closed';
  end if;

  -- The names: whichever languages were filled in, tidied; at least one, each a sensible length.
  foreach n in array array['name_he', 'name_ru', 'name_en'] loop
    if btrim(coalesce(form ->> n, '')) <> '' then
      names := names || btrim(regexp_replace(form ->> n, '\s+', ' ', 'g'));
      kept := kept || jsonb_build_object(n, names[array_upper(names, 1)]);
    end if;
  end loop;
  if names is null or exists (select 1 from unnest(names) x where length(x) < 2 or length(x) > 80) then
    return 'invalid';
  end if;
  if length(digits) < 9 or length(digits) > 15 then
    return 'invalid';
  end if;

  -- The event's own fields: each answer must look like its type; a required one must be given.
  for f in select * from jsonb_array_elements(e.signup_fields) loop
    k := f ->> 'key';
    req := coalesce((f ->> 'required')::boolean, false);
    v := btrim(coalesce(form ->> k, ''));
    if k is null or k in ('name_he', 'name_ru', 'name_en', 'phone') then continue; end if;
    if v = '' or (f ->> 'type' = 'yesno' and v = 'no') or (f ->> 'type' = 'counter' and v = '0') then
      if req then return 'invalid'; end if;
      if v = '' then continue; end if;
    end if;
    good := case f ->> 'type'
      when 'text' then length(v) <= 200
      when 'textarea' then length(v) <= 500
      when 'number' then v ~ '^-?[0-9]{1,9}([.,][0-9]{1,3})?$'
      when 'counter' then v ~ '^[0-9]{1,2}$'
      when 'phone' then length(v) <= 30 and length(regexp_replace(v, '\D', '', 'g')) between 9 and 15
      when 'email' then length(v) <= 120 and v ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
      when 'id' then length(v) between 5 and 20 and v !~ '[^0-9A-Za-z -]'
      when 'date' then v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      when 'yesno' then v in ('yes', 'no')
      when 'choice' then coalesce(f -> 'options', '[]') ? v
      else false end;
    if not good then return 'invalid'; end if;
    kept := kept || jsonb_build_object(k, case when f ->> 'type' = 'email' then lower(v) else v end);
  end loop;

  if exists (select 1 from public.entries x where x.event_id = eid and regexp_replace(x.phone, '\D', '', 'g') = digits) then
    return 'already';
  end if;
  if (select count(*) from public.entries x where x.event_id = eid) >= coalesce(e.capacity, 200) then
    return 'full';
  end if;
  -- A brake on a script filling the list: no more than 30 online sign-ups to one event in an hour.
  if (select count(*) from public.entries x where x.event_id = eid and x.online and x.created_at > now() - interval '1 hour') >= 30 then
    return 'busy';
  end if;

  insert into public.entries (event_id, held_on, guest_name, phone, amount, online, details)
  values (eid, e.held_on, array_to_string(names, ' / '), tel, e.price, true, kept);
  return 'ok';
end $$;
