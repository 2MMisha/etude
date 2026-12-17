-- Master classes, stage 3 (owner, 2026-12-17): a waiting list, pushes (opening, the day before, the day after),
-- and a "came" mark. Nothing about money changes except that a waiting student is charged when promoted.
-- Waiting entries do not take a place. Every function is new or a create-or-replace copy of stage 1/2 ones.
-- ASCII only.

alter table public.entries
  add column waiting boolean not null default false,
  add column came boolean not null default false;
alter table public.events
  add column remind boolean not null default true,
  add column thanks boolean not null default true,
  add column after_link text not null default '';

-- Places taken count only entries that are not waiting.
create or replace function public.event_state(e public.events, wanted int default 1) returns text
language sql stable set search_path = '' as $$
  select case
    when e.held_on < (now() at time zone 'Asia/Jerusalem')::date or (e.signup_until is not null and now() > e.signup_until) then 'closed'
    when (select count(*) from public.entries x where x.event_id = e.id and not x.waiting) + wanted > coalesce(e.capacity, 200) then 'full'
    else 'open' end;
$$;

create function public.event_places_left(e public.events) returns int
language sql stable set search_path = '' as $$
  select case when e.capacity is not null then greatest(0, e.capacity - (select count(*)::int from public.entries x where x.event_id = e.id and not x.waiting)) end;
$$;

-- Push to students' families (and their own logins) with a chosen page to open; push_families always opens the schedule.
create function public.push_students(student_ids uuid[], msg jsonb, url text default 'https://etude.ristar.co/student/') returns void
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
    where x.lang in ('he', 'ru', 'en')
    group by x.lang
  loop
    perform public.push_users(g.users, g.lang, msg -> g.lang ->> 0, msg -> g.lang ->> 1, url);
  end loop;
end $$;

-- The three-language text of one kind of master class push: placed | remind | thanks | announce.
create function public.event_msg(kind text, e public.events) returns jsonb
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
      select jsonb_agg(to_jsonb(replace(replace(replace(replace(replace(v, '{t}', e.title), '{w}', w), '{h}', h), '{p}', p), '{l}', l)) order by o)
      from jsonb_array_elements_text(tpl -> lg) with ordinality as x(v, o)));
  end loop;
  return out;
end $$;

-- A student's entry (a charge too, unless it waits), as add_entry makes it.
drop function public.entry_for_student(public.events, uuid, jsonb, uuid);
create function public.entry_for_student(e public.events, sid uuid, details jsonb, partner_of uuid default null, waiting boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  eid uuid;
  amt numeric := public.event_price(e, true);
begin
  insert into public.entries (event_id, held_on, student_id, amount, online, details, partner_of, waiting)
  values (e.id, e.held_on, sid, amt, true, details, partner_of, waiting) returning id into eid;
  if not waiting then
    insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id)
    values (sid, 'entry', e.held_on, e.title, amt, amt, eid);
  end if;
  return eid;
end $$;

-- When a place frees up (an entry deleted, or one put on the list), the earliest waiting sign-ups that fit take it:
-- a first entry with its partner only if both fit; a later single may pass a pair that does not fit.
create function public.promote_waiting() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  eid uuid := case when tg_op = 'DELETE' then old.event_id else new.event_id end;
  fid uuid;
  r record;
  sids uuid[];
begin
  select * into e from public.events where id = eid;
  if not found or e.capacity is null or e.held_on < (now() at time zone 'Asia/Jerusalem')::date then return null; end if;
  loop
    select x.id into fid from public.entries x
    where x.event_id = e.id and x.waiting and x.partner_of is null
      and 1 + (select count(*) from public.entries p where p.partner_of = x.id)
          <= e.capacity - (select count(*) from public.entries y where y.event_id = e.id and not y.waiting)
    order by x.created_at, x.id limit 1;
    exit when fid is null;
    for r in
      update public.entries set waiting = false,
        amount = public.event_price(e, student_id is not null)
      where id = fid or partner_of = fid
      returning id, student_id, amount
    loop
      if r.student_id is not null then
        insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id)
        values (r.student_id, 'entry', e.held_on, e.title, r.amount, r.amount, r.id);
        sids := sids || r.student_id;
      end if;
    end loop;
  end loop;
  -- Guests have no app: only students are told.
  if coalesce(array_length(sids, 1), 0) > 0 then
    perform public.push_students(sids, public.event_msg('placed', e), 'https://etude.ristar.co/student/signup/?e=' || e.id);
  end if;
  return null;
end $$;
create trigger entries_promote_delete after delete on public.entries
  for each row when (not old.waiting) execute function public.promote_waiting();
create trigger entries_promote_update after update of waiting on public.entries
  for each row when (new.waiting and not old.waiting) execute function public.promote_waiting();

create or replace function public.public_event(eid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', e.title, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes,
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

-- Answers: ok | waitlist | already | full | closed | invalid | busy.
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
  wait boolean := false;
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
  if public.event_state(e, case when partner <> '' then 2 else 1 end) = 'full' then
    if e.capacity is null then return 'full'; end if;
    wait := true;
  end if;
  if (select count(*) from public.entries x where x.event_id = eid and x.online and x.created_at > now() - interval '1 hour') >= 30 then return 'busy'; end if;

  amt := public.event_price(e, false);
  if mail <> '' then kept := kept || jsonb_build_object('email', mail); end if;
  insert into public.entries (event_id, held_on, guest_name, phone, email, amount, online, details, waiting)
  values (eid, e.held_on, array_to_string(names, ' / '), tel, mail, amt, true, kept || answers, wait)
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

-- 'mine' = my students in; 'waiting' = my students on the list.
create or replace function public.family_events() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'held_on', e.held_on, 'start_time', e.start_time, 'minutes', e.minutes, 'hall', e.hall,
    'trainer', t.full_name, 'price', public.event_price(e, true), 'state', public.event_state(e),
    'places_left', public.event_places_left(e), 'capacity', e.capacity,
    'description', e.description, 'poster', e.poster, 'place', e.place,
    'mine', (select coalesce(jsonb_agg(x.student_id), '[]') from public.entries x where x.event_id = e.id and not x.waiting and x.student_id in (select public.my_students())),
    'waiting', (select coalesce(jsonb_agg(x.student_id), '[]') from public.entries x where x.event_id = e.id and x.waiting and x.student_id in (select public.my_students()))
  ) order by e.held_on, e.start_time), '[]')
  from public.events e left join public.trainers t on t.id = e.trainer_id
  where e.in_app and e.held_on >= (now() at time zone 'Asia/Jerusalem')::date and public.family_approved();
$$;

-- The day before: the students who are in (not waiting) are reminded. Returns how many events.
create function public.event_reminders(on_day date default null) returns int
language plpgsql security definer set search_path = '' as $$
declare e public.events; n int := 0;
begin
  for e in select * from public.events where remind and held_on = coalesce(on_day, (now() at time zone 'Asia/Jerusalem')::date) + 1 loop
    perform public.push_students(array(select x.student_id from public.entries x where x.event_id = e.id and not x.waiting and x.student_id is not null),
      public.event_msg('remind', e), 'https://etude.ristar.co/student/signup/?e=' || e.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- The day after: thanks (and the link) to the students marked as came.
create function public.event_thanks(on_day date default null) returns int
language plpgsql security definer set search_path = '' as $$
declare e public.events; n int := 0;
begin
  for e in select * from public.events where thanks and held_on = coalesce(on_day, (now() at time zone 'Asia/Jerusalem')::date) - 1 loop
    perform public.push_students(array(select x.student_id from public.entries x where x.event_id = e.id and x.came and x.student_id is not null),
      public.event_msg('thanks', e));
    n := n + 1;
  end loop;
  return n;
end $$;

-- Staff: tell families about a master class. audience = {"all": true} | {"group_id": uuid} (combined groups too) | {"age": "kids" | "adults"}
-- (under 18 / 18 and over by the birth date; no birth date = in neither). Families with a student already in or on the list are skipped.
create function public.event_announce(eid uuid, audience jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  sids uuid[];
  gid uuid := nullif(audience ->> 'group_id', '')::uuid;
  age text := audience ->> 'age';
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  select * into e from public.events where id = eid;
  if not found then raise exception 'no such event'; end if;
  if not (coalesce((audience ->> 'all')::boolean, false) or gid is not null or coalesce(age in ('kids', 'adults'), false)) then raise exception 'choose who to tell'; end if;
  select coalesce(array_agg(s.id), '{}') into sids
  from public.students s join public.clients c on c.id = s.client_id
  where not s.archived and c.approved and not c.archived
    and not exists (select 1 from public.entries x where x.event_id = eid and x.student_id = s.id)
    and (coalesce((audience ->> 'all')::boolean, false)
      or (gid is not null and exists (select 1 from public.enrollments en where en.student_id = s.id and public.in_group(en.group_id, gid)))
      or (age = 'kids' and s.birth_date > current_date - interval '18 years')
      or (age = 'adults' and s.birth_date <= current_date - interval '18 years'));
  perform public.push_students(sids, public.event_msg('announce', e), 'https://etude.ristar.co/student/signup/?e=' || eid);
  return (select count(distinct c.id)::int from public.students s join public.clients c on c.id = s.client_id
          where s.id = any (sids) and c.user_id is not null);
end $$;

revoke all on function public.event_places_left(public.events), public.push_students(uuid[], jsonb, text), public.event_msg(text, public.events),
  public.entry_for_student(public.events, uuid, jsonb, uuid, boolean), public.promote_waiting(),
  public.event_reminders(date), public.event_thanks(date) from public, anon, authenticated;
revoke all on function public.event_announce(uuid, jsonb) from public, anon;
grant execute on function public.event_announce(uuid, jsonb) to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('etude-event-reminders', '0 15 * * *', 'select public.event_reminders()');
    perform cron.schedule('etude-event-thanks', '0 7 * * *', 'select public.event_thanks()');
  end if;
end $$;
