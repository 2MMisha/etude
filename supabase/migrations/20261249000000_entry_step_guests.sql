-- Staff add or remove one guest on an existing entry: seats, amount and the student's charge follow.
-- The price of one place is taken from the entry itself, so early-bird and client prices stay as sold.
create function public.entry_step_guests(eid uuid, step int) returns void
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
  where c.entry_id = e.id;
end $$;
revoke all on function public.entry_step_guests(uuid, int) from public, anon;
grant execute on function public.entry_step_guests(uuid, int) to authenticated;

-- A removed guest frees a place for the waiting list.
create trigger entries_promote_seats after update of seats on public.entries
  for each row when (new.seats < old.seats and not new.waiting) execute function public.promote_waiting();
