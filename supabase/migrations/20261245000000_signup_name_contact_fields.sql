-- The sign-up form of a master class has no fixed fields any more (owner, 2026-12-17):
-- names (he / ru / en), phone and email are field types like the others, built in
-- the CRM. Each answer is checked by its field's type and required flag.
--  * a form with a name field needs at least one name answered; without one the
--    guest is named by the phone, else the email, else 'Online';
--  * a form with a phone and an email field, neither required, needs one of them
--    (what every event had until now);
--  * a signed-in family never answers names: the student card fills them.
-- ASCII only.

alter table public.events alter column signup_fields set default '[{"key": "name_he", "type": "name_he", "required": false, "label": {"he": "\u05e9\u05dd \u05de\u05dc\u05d0 \u05d1\u05e2\u05d1\u05e8\u05d9\u05ea", "ru": "\u0418\u043c\u044f \u0438 \u0444\u0430\u043c\u0438\u043b\u0438\u044f \u043d\u0430 \u0438\u0432\u0440\u0438\u0442\u0435", "en": "Full name in Hebrew"}}, {"key": "name_ru", "type": "name_ru", "required": false, "label": {"he": "\u05e9\u05dd \u05de\u05dc\u05d0 \u05d1\u05e8\u05d5\u05e1\u05d9\u05ea", "ru": "\u0418\u043c\u044f \u0438 \u0444\u0430\u043c\u0438\u043b\u0438\u044f \u043d\u0430 \u0440\u0443\u0441\u0441\u043a\u043e\u043c", "en": "Full name in Russian"}}, {"key": "name_en", "type": "name_en", "required": false, "label": {"he": "\u05e9\u05dd \u05de\u05dc\u05d0 \u05d1\u05d0\u05e0\u05d2\u05dc\u05d9\u05ea", "ru": "\u0418\u043c\u044f \u0438 \u0444\u0430\u043c\u0438\u043b\u0438\u044f \u043d\u0430 \u0430\u043d\u0433\u043b\u0438\u0439\u0441\u043a\u043e\u043c", "en": "Full name in English"}}, {"key": "phone", "type": "phone", "required": true, "label": {"he": "\u05d8\u05dc\u05e4\u05d5\u05df", "ru": "\u0422\u0435\u043b\u0435\u0444\u043e\u043d", "en": "Phone"}}, {"key": "email", "type": "email", "required": false, "label": {"he": "\u05d0\u05d9\u05de\u05d9\u05d9\u05dc", "ru": "\u042d\u043b. \u043f\u043e\u0447\u0442\u0430", "en": "Email"}}, {"key": "id_number", "type": "id", "required": true, "label": {"he": "\u05de\u05e1\u05e4\u05e8 \u05ea\u05e2\u05d5\u05d3\u05ea \u05d6\u05d4\u05d5\u05ea", "ru": "\u041d\u043e\u043c\u0435\u0440 \u0443\u0434\u043e\u0441\u0442\u043e\u0432\u0435\u0440\u0435\u043d\u0438\u044f \u043b\u0438\u0447\u043d\u043e\u0441\u0442\u0438", "en": "ID number"}}, {"key": "comment", "type": "textarea", "required": false, "label": {"he": "\u05d4\u05e2\u05e8\u05d5\u05ea", "ru": "\u041a\u043e\u043c\u043c\u0435\u043d\u0442\u0430\u0440\u0438\u0438", "en": "Comments"}}]'::jsonb;

-- Existing events keep their form: the old fixed fields go in front, none required.
update public.events e set signup_fields = (
  select coalesce(jsonb_agg(x), '[]') || e.signup_fields from jsonb_array_elements('[{"key": "name_he", "type": "name_he", "required": false, "label": {"he": "\u05e9\u05dd \u05de\u05dc\u05d0 \u05d1\u05e2\u05d1\u05e8\u05d9\u05ea", "ru": "\u0418\u043c\u044f \u0438 \u0444\u0430\u043c\u0438\u043b\u0438\u044f \u043d\u0430 \u0438\u0432\u0440\u0438\u0442\u0435", "en": "Full name in Hebrew"}}, {"key": "name_ru", "type": "name_ru", "required": false, "label": {"he": "\u05e9\u05dd \u05de\u05dc\u05d0 \u05d1\u05e8\u05d5\u05e1\u05d9\u05ea", "ru": "\u0418\u043c\u044f \u0438 \u0444\u0430\u043c\u0438\u043b\u0438\u044f \u043d\u0430 \u0440\u0443\u0441\u0441\u043a\u043e\u043c", "en": "Full name in Russian"}}, {"key": "name_en", "type": "name_en", "required": false, "label": {"he": "\u05e9\u05dd \u05de\u05dc\u05d0 \u05d1\u05d0\u05e0\u05d2\u05dc\u05d9\u05ea", "ru": "\u0418\u043c\u044f \u0438 \u0444\u0430\u043c\u0438\u043b\u0438\u044f \u043d\u0430 \u0430\u043d\u0433\u043b\u0438\u0439\u0441\u043a\u043e\u043c", "en": "Full name in English"}}, {"key": "phone", "type": "phone", "required": false, "label": {"he": "\u05d8\u05dc\u05e4\u05d5\u05df", "ru": "\u0422\u0435\u043b\u0435\u0444\u043e\u043d", "en": "Phone"}}, {"key": "email", "type": "email", "required": false, "label": {"he": "\u05d0\u05d9\u05de\u05d9\u05d9\u05dc", "ru": "\u042d\u043b. \u043f\u043e\u0447\u0442\u0430", "en": "Email"}}]'::jsonb) x
  where not exists (select 1 from jsonb_array_elements(e.signup_fields) f where f ->> 'type' = x ->> 'type')
);

-- The event's fields checked against the answers: the kept answers, or null when one is wrong or a required one is missing.
create or replace function public.signup_answers(fields jsonb, form jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  kept jsonb := '{}';
  f jsonb; k text; v text; req boolean; good boolean;
begin
  for f in select * from jsonb_array_elements(fields) loop
    k := f ->> 'key';
    req := coalesce((f ->> 'required')::boolean, false);
    v := btrim(coalesce(form ->> k, ''));
    if f ->> 'type' like 'name\_%' then v := btrim(regexp_replace(v, '\s+', ' ', 'g')); end if;
    if k is null or k = 'partner' then continue; end if;
    if v = '' or (f ->> 'type' = 'yesno' and v = 'no') or (f ->> 'type' = 'counter' and v = '0') then
      if req then return null; end if;
      if v = '' then continue; end if;
    end if;
    good := case f ->> 'type'
      when 'name_he' then length(v) between 2 and 80
      when 'name_ru' then length(v) between 2 and 80
      when 'name_en' then length(v) between 2 and 80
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
revoke all on function public.signup_answers(jsonb, jsonb) from public, anon, authenticated;

-- form = {partner, <field key>: answer}. Answers: ok | waitlist | already | full | closed | invalid | busy.
create or replace function public.public_signup(eid uuid, form jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  f jsonb;
  names text[] := '{}';
  has_name boolean := false;
  has_phone boolean := false;
  has_email boolean := false;
  all_optional boolean := true;
  tel text := '';
  mail text := '';
  digits text;
  partner text := btrim(regexp_replace(coalesce(form ->> 'partner', ''), '\s+', ' ', 'g'));
  answers jsonb;
  who text;
  amt numeric;
  first_id uuid;
  wait boolean := false;
begin
  select * into e from public.events where id = eid and public_signup;
  if not found then return 'closed'; end if;
  if public.event_state(e) = 'closed' then return 'closed'; end if;

  if partner <> '' and (not e.pairs or length(partner) < 2 or length(partner) > 80) then return 'invalid'; end if;
  answers := public.signup_answers(e.signup_fields, form);
  if answers is null then return 'invalid'; end if;

  for f in select * from jsonb_array_elements(e.signup_fields) loop
    who := answers ->> (f ->> 'key');
    case
      when f ->> 'type' like 'name\_%' then
        has_name := true;
        if who is not null then names := names || who; end if;
      when f ->> 'type' = 'phone' then
        has_phone := true;
        all_optional := all_optional and not coalesce((f ->> 'required')::boolean, false);
        if tel = '' and who is not null then tel := who; end if;
      when f ->> 'type' = 'email' then
        has_email := true;
        all_optional := all_optional and not coalesce((f ->> 'required')::boolean, false);
        if mail = '' and who is not null then mail := who; end if;
      else null;
    end case;
  end loop;
  if has_name and cardinality(names) = 0 then return 'invalid'; end if;
  if has_phone and has_email and all_optional and tel = '' and mail = '' then return 'invalid'; end if;
  digits := regexp_replace(tel, '\D', '', 'g');

  if exists (select 1 from public.entries x where x.event_id = eid and x.partner_of is null
             and ((digits <> '' and regexp_replace(x.phone, '\D', '', 'g') = digits) or (mail <> '' and x.email = mail))) then
    return 'already';
  end if;
  if public.event_state(e, case when partner <> '' then 2 else 1 end) = 'full' then
    if e.capacity is null then return 'full'; end if;
    wait := true;
  end if;
  if (select count(*) from public.entries x where x.event_id = eid and x.online and x.created_at > now() - interval '1 hour') >= 30 then return 'busy'; end if;

  amt := public.event_price(e, false);
  insert into public.entries (event_id, held_on, guest_name, phone, email, amount, online, details, waiting)
  values (eid, e.held_on,
    case when cardinality(names) > 0 then array_to_string(names, ' / ') else coalesce(nullif(tel, ''), nullif(mail, ''), 'Online') end,
    tel, mail, amt, true, answers, wait)
  returning id into first_id;
  if partner <> '' then
    insert into public.entries (event_id, held_on, guest_name, amount, online, partner_of, details, waiting)
    values (eid, e.held_on, partner, amt, true, first_id, '{}', wait);
  end if;
  return case when wait then 'waitlist' else 'ok' end;
end $$;

create or replace function public.family_event_signup(eid uuid, sids uuid[], partner jsonb default null, answers jsonb default '{}') returns text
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
  wait boolean := false;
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
  if public.event_state(e, wanted) = 'full' then
    if e.capacity is null then return 'full'; end if;
    wait := true;
  end if;

  foreach sid in array sids loop
    select * into s from public.students where id = sid;
    select * into c from public.clients where id = s.client_id;
    form := coalesce(answers -> sid::text, '{}');
    -- What the card knows fills what was left empty.
    -- Names always come from the card (a missing one is not required of a family).
    for f in select * from jsonb_array_elements(e.signup_fields) loop
      if f ->> 'type' like 'name\_%' then
        form := form || jsonb_build_object(f ->> 'key', case f ->> 'type'
          when 'name_he' then coalesce(s.full_name, '')
          when 'name_en' then coalesce(s.full_name_en, '')
          else '' end);
      elsif btrim(coalesce(form ->> (f ->> 'key'), '')) = '' then
        form := form || jsonb_build_object(f ->> 'key', case f ->> 'type'
          when 'id' then coalesce(s.id_number, '')
          when 'email' then coalesce(nullif(s.email, ''), c.email, '')
          when 'phone' then coalesce(nullif(s.phone, ''), c.phone, '')
          else '' end);
      end if;
    end loop;
    kept := public.signup_answers(
      (select coalesce(jsonb_agg(case when x ->> 'type' like 'name\_%' then x || '{"required": false}' else x end), '[]') from jsonb_array_elements(e.signup_fields) x),
      form);
    if kept is null then raise exception 'invalid'; end if;
    first_id := public.entry_for_student(e, sid, kept, null, wait);
    update public.entries set phone = coalesce(nullif(s.phone, ''), c.phone, ''), email = coalesce(nullif(s.email, ''), c.email, '') where id = first_id;
  end loop;
  if psid is not null then
    perform public.entry_for_student(e, psid, '{}', first_id, wait);
  elsif pname <> '' then
    insert into public.entries (event_id, held_on, guest_name, amount, online, partner_of, details, waiting)
    values (eid, e.held_on, pname, public.event_price(e, false), true, first_id, '{}', wait);
  end if;
  return case when wait then 'waitlist' else 'ok' end;
exception when raise_exception then
  if sqlerrm = 'invalid' then return 'invalid'; end if;
  raise;
end $$;
