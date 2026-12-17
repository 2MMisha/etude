-- Master classes, stage 1 (owner, 2026-12-17):
-- * a sign-up needs a name in at least one language and a phone OR an email;
-- * a signed-in family signs up one or more of its students: details come from
--   the student card, the entry is a charge on the family's account;
-- * events.in_app shows the master class in the students' app;
-- * prices: price = guest price, client_price (null = the same) for the school's
--   students, early_off shekels off both until early_until;
-- * signup_until closes sign-up earlier than the day itself;
-- * pairs: a sign-up can bring a partner (a student from the card or a name);
--   two entries, two places.
-- ASCII only.

alter table public.events
  add column in_app boolean not null default false,
  add column client_price numeric(10, 2) check (client_price >= 0),
  add column early_off numeric(10, 2) check (early_off >= 0),
  add column early_until date,
  add column signup_until timestamptz,
  add column pairs boolean not null default false;
alter table public.entries
  add column email text not null default '',
  add column partner_of uuid references public.entries (id) on delete cascade;

-- Email is part of the base form now: drop it from every event's own fields.
alter table public.events alter column signup_fields set default '[
  {"key": "id_number", "type": "id", "required": true, "label": {"he": "מספר תעודת זהות", "ru": "Номер удостоверения личности", "en": "ID number"}},
  {"key": "comment", "type": "textarea", "required": false, "label": {"he": "הערות", "ru": "Комментарии", "en": "Comments"}}
]'::jsonb;
update public.events set signup_fields = coalesce((select jsonb_agg(f) from jsonb_array_elements(signup_fields) f where f ->> 'key' <> 'email'), '[]');

-- What one entry costs now: guest or client price, less the early discount.
create function public.event_price(e public.events, client boolean) returns numeric
language sql stable set search_path = '' as $$
  select greatest(0, (case when client then coalesce(e.client_price, e.price) else e.price end)
    - case when e.early_until is not null and (now() at time zone 'Asia/Jerusalem')::date <= e.early_until then coalesce(e.early_off, 0) else 0 end);
$$;

-- open | closed | full (fewer places than wanted)
create function public.event_state(e public.events, wanted int default 1) returns text
language sql stable set search_path = '' as $$
  select case
    when e.held_on < (now() at time zone 'Asia/Jerusalem')::date or (e.signup_until is not null and now() > e.signup_until) then 'closed'
    when (select count(*) from public.entries x where x.event_id = e.id) + wanted > coalesce(e.capacity, 200) then 'full'
    else 'open' end;
$$;

-- The event's own fields checked against the answers: the kept answers, or null when one is wrong or a required one is missing.
create function public.signup_answers(fields jsonb, form jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  kept jsonb := '{}';
  f jsonb; k text; v text; req boolean; good boolean;
begin
  for f in select * from jsonb_array_elements(fields) loop
    k := f ->> 'key';
    req := coalesce((f ->> 'required')::boolean, false);
    v := btrim(coalesce(form ->> k, ''));
    if k is null or k in ('name_he', 'name_ru', 'name_en', 'phone', 'email', 'partner') then continue; end if;
    if v = '' or (f ->> 'type' = 'yesno' and v = 'no') or (f ->> 'type' = 'counter' and v = '0') then
      if req then return null; end if;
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
    if not good then return null; end if;
    kept := kept || jsonb_build_object(k, case when f ->> 'type' = 'email' then lower(v) else v end);
  end loop;
  return kept;
end $$;
revoke all on function public.event_price(public.events, boolean), public.event_state(public.events, int), public.signup_answers(jsonb, jsonb) from public, anon, authenticated;

create or replace function public.public_event(eid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes,
    'hall', e.hall, 'trainer', t.full_name, 'fields', e.signup_fields, 'pairs', e.pairs,
    'price', public.event_price(e, false), 'client_price', public.event_price(e, true),
    'early_until', case when e.early_off > 0 and e.early_until >= (now() at time zone 'Asia/Jerusalem')::date then e.early_until end,
    'signup_until', e.signup_until,
    'places_left', case when e.capacity is not null then greatest(0, e.capacity - (select count(*) from public.entries x where x.event_id = e.id)) end,
    'state', public.event_state(e)
  )
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.id = eid and (e.public_signup or (e.in_app and public.family_approved()));
$$;

-- form = {name_he, name_ru, name_en, phone, email, partner, <field key>: answer}.
-- Answers: ok | already | full | closed | invalid | busy.
create or replace function public.public_signup(eid uuid, form jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  names text[];
  n text;
  tel text := btrim(coalesce(form ->> 'phone', ''));
  digits text := regexp_replace(tel, '\D', '', 'g');
  mail text := lower(btrim(coalesce(form ->> 'email', '')));
  partner text := btrim(regexp_replace(coalesce(form ->> 'partner', ''), '\s+', ' ', 'g'));
  kept jsonb := '{}';
  answers jsonb;
  amt numeric;
  first_id uuid;
begin
  select * into e from public.events where id = eid and public_signup;
  if not found then return 'closed'; end if;
  if public.event_state(e) = 'closed' then return 'closed'; end if;

  foreach n in array array['name_he', 'name_ru', 'name_en'] loop
    if btrim(coalesce(form ->> n, '')) <> '' then
      names := names || btrim(regexp_replace(form ->> n, '\s+', ' ', 'g'));
      kept := kept || jsonb_build_object(n, names[array_upper(names, 1)]);
    end if;
  end loop;
  if names is null or exists (select 1 from unnest(names) x where length(x) < 2 or length(x) > 80) then return 'invalid'; end if;
  -- A phone or an email, at least one; whichever is given must look right.
  if tel = '' and mail = '' then return 'invalid'; end if;
  if tel <> '' and (length(digits) < 9 or length(digits) > 15) then return 'invalid'; end if;
  if mail <> '' and (length(mail) > 120 or mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then return 'invalid'; end if;
  if partner <> '' and (not e.pairs or length(partner) < 2 or length(partner) > 80) then return 'invalid'; end if;
  answers := public.signup_answers(e.signup_fields, form);
  if answers is null then return 'invalid'; end if;

  if exists (select 1 from public.entries x where x.event_id = eid and x.partner_of is null
             and ((digits <> '' and regexp_replace(x.phone, '\D', '', 'g') = digits) or (mail <> '' and x.email = mail))) then
    return 'already';
  end if;
  if public.event_state(e, case when partner <> '' then 2 else 1 end) = 'full' then return 'full'; end if;
  if (select count(*) from public.entries x where x.event_id = eid and x.online and x.created_at > now() - interval '1 hour') >= 30 then return 'busy'; end if;

  amt := public.event_price(e, false);
  if mail <> '' then kept := kept || jsonb_build_object('email', mail); end if;
  insert into public.entries (event_id, held_on, guest_name, phone, email, amount, online, details)
  values (eid, e.held_on, array_to_string(names, ' / '), tel, mail, amt, true, kept || answers)
  returning id into first_id;
  if partner <> '' then
    insert into public.entries (event_id, held_on, guest_name, amount, online, partner_of, details)
    values (eid, e.held_on, partner, amt, true, first_id, '{}');
  end if;
  return 'ok';
end $$;

-- A charge for a student's entry, as add_entry makes it.
create function public.entry_for_student(e public.events, sid uuid, details jsonb, partner_of uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  eid uuid;
  amt numeric := public.event_price(e, true);
begin
  insert into public.entries (event_id, held_on, student_id, amount, online, details, partner_of)
  values (e.id, e.held_on, sid, amt, true, details, partner_of) returning id into eid;
  insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id)
  values (sid, 'entry', e.held_on, e.title, amt, amt, eid);
  return eid;
end $$;
revoke all on function public.entry_for_student(public.events, uuid, jsonb, uuid) from public, anon, authenticated;

-- A signed-in family (or a student's own login) signs up its students.
-- sids: its students; partner: {"student_id": the first student's partner from the card} or {"name": a guest},
-- only with one student; answers: {student id: {field key: answer}}, empty ones taken from the student card.
create function public.family_event_signup(eid uuid, sids uuid[], partner jsonb default null, answers jsonb default '{}') returns text
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  s public.students;
  c public.clients;
  sid uuid;
  form jsonb;
  kept jsonb;
  f jsonb;
  first_id uuid;
  psid uuid := nullif(partner ->> 'student_id', '')::uuid;
  pname text := btrim(regexp_replace(coalesce(partner ->> 'name', ''), '\s+', ' ', 'g'));
  wanted int;
begin
  select * into e from public.events where id = eid and (public_signup or in_app);
  if not found or public.event_state(e) = 'closed' then return 'closed'; end if;
  sids := array(select distinct x from unnest(sids) x);
  if coalesce(array_length(sids, 1), 0) = 0 or exists (select 1 from unnest(sids) x where x not in (select public.my_students())) then
    return 'invalid';
  end if;
  if (psid is not null or pname <> '') and (not e.pairs or array_length(sids, 1) <> 1) then return 'invalid'; end if;
  if psid is not null and psid <> (select partner_id from public.students where id = sids[1]) then return 'invalid'; end if;
  if pname <> '' and (length(pname) < 2 or length(pname) > 80) then return 'invalid'; end if;
  if exists (select 1 from public.entries x where x.event_id = eid and (x.student_id = any (sids) or x.student_id = psid)) then
    return 'already';
  end if;
  wanted := array_length(sids, 1) + case when psid is not null or pname <> '' then 1 else 0 end;
  if public.event_state(e, wanted) = 'full' then return 'full'; end if;

  foreach sid in array sids loop
    select * into s from public.students where id = sid;
    select * into c from public.clients where id = s.client_id;
    form := coalesce(answers -> sid::text, '{}');
    -- What the card knows fills what was left empty.
    for f in select * from jsonb_array_elements(e.signup_fields) loop
      if btrim(coalesce(form ->> (f ->> 'key'), '')) = '' then
        form := form || jsonb_build_object(f ->> 'key', case f ->> 'type'
          when 'id' then coalesce(s.id_number, '')
          when 'email' then coalesce(nullif(s.email, ''), c.email, '')
          when 'phone' then coalesce(nullif(s.phone, ''), c.phone, '')
          else '' end);
      end if;
    end loop;
    kept := public.signup_answers(e.signup_fields, form);
    if kept is null then raise exception 'invalid'; end if;
    first_id := public.entry_for_student(e, sid, kept);
    update public.entries set phone = coalesce(nullif(s.phone, ''), c.phone, ''), email = coalesce(nullif(s.email, ''), c.email, '') where id = first_id;
  end loop;
  if psid is not null then
    perform public.entry_for_student(e, psid, '{}', first_id);
  elsif pname <> '' then
    insert into public.entries (event_id, held_on, guest_name, amount, online, partner_of, details)
    values (eid, e.held_on, pname, public.event_price(e, false), true, first_id, '{}');
  end if;
  return 'ok';
exception when raise_exception then
  if sqlerrm = 'invalid' then return 'invalid'; end if;
  raise;
end $$;

-- The master classes shown in the app, for a signed-in family: what is open and which of its students are in.
create function public.family_events() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes, 'hall', e.hall,
    'trainer', t.full_name, 'price', public.event_price(e, true), 'state', public.event_state(e),
    'places_left', case when e.capacity is not null then greatest(0, e.capacity - (select count(*) from public.entries x where x.event_id = e.id)) end,
    'mine', (select coalesce(jsonb_agg(x.student_id), '[]') from public.entries x where x.event_id = e.id and x.student_id in (select public.my_students()))
  ) order by e.held_on, e.start_time), '[]')
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.in_app and e.held_on >= (now() at time zone 'Asia/Jerusalem')::date and public.family_approved();
$$;

revoke all on function public.family_event_signup(uuid, uuid[], jsonb, jsonb), public.family_events() from public, anon;
grant execute on function public.family_event_signup(uuid, uuid[], jsonb, jsonb), public.family_events() to authenticated;

-- For the sign-up page of a signed-in family: its students, which details their cards already hold
-- (those questions are not asked), and each one's dance partner from the card (first name only).
create function public.my_signup_people() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'full_name', s.full_name, 'full_name_en', s.full_name_en,
    'has_id', coalesce(s.id_number, '') <> '',
    'has_email', coalesce(nullif(s.email, ''), c.email, '') <> '',
    'has_phone', coalesce(nullif(s.phone, ''), c.phone, '') <> '',
    'partner_id', p.id, 'partner', split_part(coalesce(nullif(p.full_name_en, ''), p.full_name), ' ', 1),
    'partner_he', split_part(p.full_name, ' ', 1)
  ) order by s.created_at), '[]')
  from public.students s join public.clients c on c.id = s.client_id
  left join public.students p on p.id = s.partner_id and not p.archived
  where s.id in (select public.my_students());
$$;
revoke all on function public.my_signup_people() from public, anon;
grant execute on function public.my_signup_people() to authenticated;
