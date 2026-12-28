-- A master class is charged only to those who came, from its day on (owner, 2026-12-24).
-- Signing a student up (family, staff, or off the waiting list) no longer makes a charge. Ticking "came"
-- makes it, unticking removes it (refused by payment_lines while a payment hangs on it).
-- "came" can be ticked only once the day of the event has arrived.
-- One-time entries to a regular group class are charged when added, as before.
-- Charges made before this rule stay as they are. ASCII only.

create function public.entry_came_charge() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  pnames text;
begin
  if new.came then
    select * into e from public.events where id = new.event_id;
    if e.held_on > (now() at time zone 'Asia/Jerusalem')::date then
      raise exception '%', 'Arrivals can be marked only from the day of the event';
    end if;
    if new.student_id is null or new.waiting or exists (select 1 from public.charges c where c.entry_id = new.id) then return null; end if;
    pnames := (select string_agg(g.guest_name, ' + ' order by g.created_at, g.id) from public.entries g where g.partner_of = new.id and g.student_id is null);
    insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id)
    values (new.student_id, 'entry', e.held_on,
      e.title || case when new.seats > 1 then ' (+' || (new.seats - 1) || ')' else '' end || case when pnames is not null then ' + ' || pnames else '' end,
      new.amount, new.amount, new.id);
  else
    delete from public.charges where entry_id = new.id;
  end if;
  return null;
end $$;
revoke all on function public.entry_came_charge() from public, anon, authenticated;

create trigger entries_came_insert after insert on public.entries
  for each row when (new.came and new.event_id is not null) execute function public.entry_came_charge();
create trigger entries_came_update after update of came on public.entries
  for each row when (new.came is distinct from old.came and new.event_id is not null) execute function public.entry_came_charge();

-- The three places that charged at sign-up, without the charge.
create or replace function public.entry_for_student(e public.events, sid uuid, details jsonb, partner_of uuid default null, waiting boolean default false, seats int default 1, extra numeric default 0, extra_note text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  eid uuid;
  amt numeric := public.event_price(e, true) * seats + coalesce(extra, 0);
begin
  insert into public.entries (event_id, held_on, student_id, amount, online, details, partner_of, waiting, seats)
  values (e.id, e.held_on, sid, amt, true, details, partner_of, waiting, seats) returning id into eid;
  return eid;
end $$;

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
      update public.entries en set waiting = false,
        amount = case
          when en.partner_of is not null and en.student_id is null then 0
          else public.event_price(e, en.student_id is not null) * en.seats
            + case when en.partner_of is null
                then public.event_price(e, false) * (select count(*) from public.entries g where g.partner_of = en.id and g.student_id is null)
                else 0 end
          end
      where en.id = fid or en.partner_of = fid
      returning en.id, en.student_id, en.amount, en.seats, en.partner_of
    loop
      if r.student_id is not null then
        sids := sids || r.student_id;
      end if;
    end loop;
  end loop;
  if coalesce(array_length(sids, 1), 0) > 0 then
    perform public.push_students(sids, public.event_msg('placed', e), 'https://etude.ristar.co/student/signup/?e=' || e.id);
  end if;
  return null;
end $$;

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
  if sid is not null and nullif(e ->> 'event_id', '') is null then
    insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id)
    values (sid, 'entry', day, label, amt, amt, eid);
  end if;
  return eid;
end $$;
