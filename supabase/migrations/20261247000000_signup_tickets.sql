-- A counter on a master class's sign-up form can be "guests" (owner, 2026-12-20): the number is
-- the people coming WITH the one who signs up; seats = 1 + guests, the amount is the price times
-- seats and that many places are taken. The field is a counter with "tickets": true; only the first one counts.
--  * entries.seats = places one entry takes (a partner entry is its own entry with 1);
--  * every count of taken places sums seats of entries that are not waiting;
--  * a full event puts the entry on the waiting list with its seats, and a promotion needs them all to fit.
-- ASCII only.

alter table public.entries add column seats int not null default 1 check (seats between 1 and 99);

-- The key of the form's tickets field, or null.
create function public.tickets_key(fields jsonb) returns text
language sql immutable set search_path = '' as $$
  select f ->> 'key' from jsonb_array_elements(coalesce(fields, '[]')) with ordinality as t(f, o)
  where f ->> 'type' = 'counter' and coalesce((f ->> 'tickets')::boolean, false)
  order by o limit 1;
$$;

-- Places an answer asks for: 1 + guests; missing, empty or 0 is one; guests outside 0..98 is -1 (refused).
create function public.tickets_seats(fields jsonb, answers jsonb) returns int
language sql immutable set search_path = '' as $$
  select case
    when public.tickets_key(fields) is null then 1
    when btrim(coalesce(answers ->> public.tickets_key(fields), '')) in ('', '0') then 1
    when btrim(answers ->> public.tickets_key(fields)) ~ '^[0-9]{1,2}$' and btrim(answers ->> public.tickets_key(fields))::int <= 98 then 1 + btrim(answers ->> public.tickets_key(fields))::int
    else -1 end;
$$;
revoke all on function public.tickets_key(jsonb), public.tickets_seats(jsonb, jsonb) from public, anon, authenticated;

-- Places taken = seats of the entries that are not waiting.
create or replace function public.event_state(e public.events, wanted int default 1) returns text
language sql stable set search_path = '' as $$
  select case
    when e.held_on < (now() at time zone 'Asia/Jerusalem')::date or (e.signup_until is not null and now() > e.signup_until) then 'closed'
    when (select coalesce(sum(x.seats), 0) from public.entries x where x.event_id = e.id and not x.waiting) + wanted > coalesce(e.capacity, 200) then 'full'
    else 'open' end;
$$;

create or replace function public.event_places_left(e public.events) returns int
language sql stable set search_path = '' as $$
  select case when e.capacity is not null then greatest(0, e.capacity - (select coalesce(sum(x.seats), 0)::int from public.entries x where x.event_id = e.id and not x.waiting)) end;
$$;

-- A student's entry (a charge too, unless it waits), as add_entry makes it; the amount is price x seats.
drop function public.entry_for_student(public.events, uuid, jsonb, uuid, boolean);
create function public.entry_for_student(e public.events, sid uuid, details jsonb, partner_of uuid default null, waiting boolean default false, seats int default 1) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  eid uuid;
  amt numeric := public.event_price(e, true) * seats;
begin
  insert into public.entries (event_id, held_on, student_id, amount, online, details, partner_of, waiting, seats)
  values (e.id, e.held_on, sid, amt, true, details, partner_of, waiting, seats) returning id into eid;
  if not waiting then
    insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id)
    values (sid, 'entry', e.held_on, e.title || case when seats > 1 then ' (+' || (seats - 1) || ')' else '' end, amt, amt, eid);
  end if;
  return eid;
end $$;
revoke all on function public.entry_for_student(public.events, uuid, jsonb, uuid, boolean, int) from public, anon, authenticated;

-- A place frees up: the earliest waiting sign-ups whose seats all fit take it (a partner needs its own place).
create or replace function public.promote_waiting() returns trigger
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
      and x.seats + (select coalesce(sum(p.seats), 0) from public.entries p where p.partner_of = x.id)
          <= e.capacity - (select coalesce(sum(y.seats), 0) from public.entries y where y.event_id = e.id and not y.waiting)
    order by x.created_at, x.id limit 1;
    exit when fid is null;
    for r in
      update public.entries set waiting = false,
        amount = public.event_price(e, student_id is not null) * seats
      where id = fid or partner_of = fid
      returning id, student_id, amount, seats
    loop
      if r.student_id is not null then
        insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id)
        values (r.student_id, 'entry', e.held_on, e.title || case when r.seats > 1 then ' (+' || (r.seats - 1) || ')' else '' end, r.amount, r.amount, r.id);
        sids := sids || r.student_id;
      end if;
    end loop;
  end loop;
  if coalesce(array_length(sids, 1), 0) > 0 then
    perform public.push_students(sids, public.event_msg('placed', e), 'https://etude.ristar.co/student/signup/?e=' || e.id);
  end if;
  return null;
end $$;

-- Staff adding an entry by hand: one place unless 'guests' (0..98, seats = 1 + guests) or 'seats' is given; the amount is what staff typed.
create or replace function public.add_entry(e jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  eid uuid;
  label text;
  day date;
  sid uuid := nullif(e ->> 'student_id', '')::uuid;
  amt numeric := (e ->> 'amount')::numeric;
  n int := least(99, greatest(1, case when nullif(e ->> 'guests', '') is not null then 1 + (e ->> 'guests')::numeric::int else coalesce(nullif(e ->> 'seats', '')::numeric::int, 1) end));
begin
  if nullif(e ->> 'event_id', '') is not null then
    select title, held_on into label, day from public.events where id = (e ->> 'event_id')::uuid;
  else
    select name into label from public.groups where id = (e ->> 'group_id')::uuid;
    day := (e ->> 'held_on')::date;
  end if;
  insert into public.entries (event_id, group_id, held_on, student_id, guest_name, amount, seats)
  values (nullif(e ->> 'event_id', '')::uuid, nullif(e ->> 'group_id', '')::uuid, day, sid, coalesce(e ->> 'guest_name', ''), amt, n)
  returning id into eid;
  if sid is not null then
    insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id)
    values (sid, 'entry', day, label, amt, amt, eid);
  end if;
  return eid;
end $$;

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
  n int;
  first_id uuid;
  wait boolean := false;
begin
  select * into e from public.events where id = eid and public_signup;
  if not found then return 'closed'; end if;
  if public.event_state(e) = 'closed' then return 'closed'; end if;

  if partner <> '' and (not e.pairs or length(partner) < 2 or length(partner) > 80) then return 'invalid'; end if;
  answers := public.signup_answers(e.signup_fields, form);
  if answers is null then return 'invalid'; end if;
  n := public.tickets_seats(e.signup_fields, answers);
  if n < 1 then return 'invalid'; end if;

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
  if public.event_state(e, n + case when partner <> '' then 1 else 0 end) = 'full' then
    if e.capacity is null then return 'full'; end if;
    wait := true;
  end if;
  if (select count(*) from public.entries x where x.event_id = eid and x.online and x.created_at > now() - interval '1 hour') >= 30 then return 'busy'; end if;

  amt := public.event_price(e, false);
  insert into public.entries (event_id, held_on, guest_name, phone, email, amount, online, details, waiting, seats)
  values (eid, e.held_on,
    case when cardinality(names) > 0 then array_to_string(names, ' / ') else coalesce(nullif(tel, ''), nullif(mail, ''), 'Online') end,
    tel, mail, amt * n, true, answers, wait, n)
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
  n int;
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
  -- Places wanted: each student's tickets (one without a tickets field), plus a partner.
  wanted := case when psid is not null or pname <> '' then 1 else 0 end;
  foreach sid in array sids loop
    n := public.tickets_seats(e.signup_fields, coalesce(answers -> sid::text, '{}'));
    if n < 1 then return 'invalid'; end if;
    wanted := wanted + n;
  end loop;
  if public.event_state(e, wanted) = 'full' then
    if e.capacity is null then return 'full'; end if;
    wait := true;
  end if;

  foreach sid in array sids loop
    select * into s from public.students where id = sid;
    select * into c from public.clients where id = s.client_id;
    form := coalesce(answers -> sid::text, '{}');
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
    n := public.tickets_seats(e.signup_fields, kept);
    first_id := public.entry_for_student(e, sid, kept, null, wait, n);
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
