-- No debt for a master class before "came" is ticked (owner, 2026-12-24). A charge left from the old rule
-- with a payment on it cannot be deleted: until the person comes it is only what was paid, and ticking
-- "came" brings it up to the entry's full amount. Changing guests before that leaves the charge alone.
-- ASCII only.

create or replace function public.entry_came_charge() returns trigger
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
    if new.student_id is null or new.waiting then return null; end if;
    if exists (select 1 from public.charges c where c.entry_id = new.id) then
      update public.charges set amount = new.amount, list_amount = new.amount
      where entry_id = new.id and not manual and amount < new.amount;
      return null;
    end if;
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

create or replace function public.entry_step_guests(eid uuid, step int) returns void
language plpgsql set search_path = '' as $$
declare
  e public.entries;
  places int;
  unit numeric;
  amt numeric;
  taken numeric;
  pnames text;
begin
  select * into e from public.entries where id = eid for update;
  if not found then raise exception 'entry not found'; end if;
  if step not in (-1, 1) or e.partner_of is not null or e.seats + step not between 1 and 99 then
    raise exception 'cannot change the number of guests here';
  end if;
  -- A guest partner is paid for by this entry, so the amount covers their place too.
  places := e.seats + (select count(*) from public.entries g where g.partner_of = e.id and g.student_id is null);
  unit := round(e.amount / places, 2);
  amt := e.amount + step * unit;
  select coalesce(sum(p.amount), 0) into taken from public.payments p where p.entry_id = e.id and not p.voided;
  taken := taken + coalesce((select sum(l.amount) from public.payment_lines l
    join public.payments p on p.id = l.payment_id and not p.voided
    join public.charges c on c.id = l.charge_id where c.entry_id = e.id), 0);
  if amt < taken then raise exception 'already paid more than the new amount: void the payment first'; end if;

  update public.entries set seats = e.seats + step, amount = amt where id = e.id;
  pnames := (select string_agg(g.guest_name, ' + ' order by g.created_at, g.id) from public.entries g where g.partner_of = e.id and g.student_id is null);
  update public.charges c set
    amount = c.amount + step * unit,
    list_amount = c.list_amount + step * round(c.list_amount / places, 2),
    description = regexp_replace(
        case when pnames is not null and right(c.description, length(pnames) + 3) = ' + ' || pnames
          then left(c.description, length(c.description) - length(pnames) - 3) else c.description end,
        ' \(\+\d+\)$', '')
      || case when e.seats + step > 1 then ' (+' || (e.seats + step - 1) || ')' else '' end
      || case when pnames is not null then ' + ' || pnames else '' end
  where c.entry_id = e.id and (e.came or e.event_id is null);
end $$;

update public.charges c set amount = b.paid, list_amount = b.paid
from public.entries e, (
  select l.charge_id, sum(l.amount) as paid from public.payment_lines l
  join public.payments p on p.id = l.payment_id and not p.voided group by l.charge_id) b
where e.id = c.entry_id and b.charge_id = c.id and e.event_id is not null and not e.came
  and not c.manual and b.paid > 0 and c.amount > b.paid;
