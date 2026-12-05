-- A hall rental can be a client's (owner, 2026-12-05): like an entry, it is either
-- a student from the database, whose account then owes the rental's price (a charge
-- of kind 'rental', kept in step with the rental), or a guest by name who pays on the
-- spot as before. A paid charge stops a change of student and the delete.
-- ASCII only.

alter table public.rentals add column student_id uuid references public.students (id) on delete restrict;

alter table public.charges drop constraint charges_kind_check;
alter table public.charges add constraint charges_kind_check
  check (kind in ('membership', 'private', 'entry', 'other', 'service', 'rental'));
alter table public.charges add column rental_id uuid references public.rentals (id) on delete cascade;
create index charges_rental on public.charges (rental_id) where rental_id is not null;

create function public.rental_charge() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Another student (or none, or no price): the old line goes - refused once it is paid.
  if tg_op = 'UPDATE' and (old.student_id is distinct from new.student_id or new.student_id is null or coalesce(new.price, 0) = 0) then
    delete from public.charges where rental_id = new.id;
  end if;
  if new.student_id is not null and coalesce(new.price, 0) > 0 then
    update public.charges set day = new.held_on, list_amount = new.price, amount = new.price,
      description = btrim(concat_ws(' ', nullif(new.hall, ''), to_char(new.start_time, 'HH24:MI')))
    where rental_id = new.id;
    if not found then
      insert into public.charges (student_id, kind, day, description, list_amount, amount, rental_id)
      values (new.student_id, 'rental', new.held_on,
              btrim(concat_ws(' ', nullif(new.hall, ''), to_char(new.start_time, 'HH24:MI'))),
              new.price, new.price, new.id);
    end if;
  end if;
  return new;
end $$;
create trigger rental_charge after insert or update of student_id, price, held_on, start_time, hall on public.rentals
  for each row execute function public.rental_charge();
revoke all on function public.rental_charge() from public, anon, authenticated;
