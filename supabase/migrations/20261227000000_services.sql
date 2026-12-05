-- Services (owner, 2026-12-05): insurance, a competition, damage, or anything typed
-- by hand, sold to one student or to many at once. A sale is kept as one row
-- (what, price, date, comment, who sold it) and puts one ordinary charge of kind
-- 'service' on each student's account, so it is owed, paid with the other lines,
-- shown in the statement, Debts, reports and the family's app like any charge.
-- Deleting a sale takes its charges with it, refused once any of them is paid.
-- The list of ready services with their prices is the setting 'services'
-- (typed in Settings; prices never live in this public repo). ASCII only.

alter table public.charges drop constraint charges_kind_check;
alter table public.charges add constraint charges_kind_check
  check (kind in ('membership', 'private', 'entry', 'other', 'service'));

create table public.service_sales (
  id uuid primary key default gen_random_uuid(),
  name jsonb not null, -- {"he": .., "ru": .., "en": ..}; a name typed by hand is the same in all three
  amount numeric(10, 2) not null check (amount >= 0),
  sold_on date not null default current_date,
  comment text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  constraint service_named check (length(btrim(coalesce(name ->> 'he', '') || coalesce(name ->> 'ru', '') || coalesce(name ->> 'en', ''))) > 0)
);
alter table public.service_sales enable row level security;
revoke all on public.service_sales from anon, authenticated;
grant select, insert, update, delete on public.service_sales to authenticated;
create policy "staff only" on public.service_sales for all to authenticated using (public.is_staff()) with check (public.is_staff());
create trigger log_change after insert or update or delete on public.service_sales for each row execute function public.log_change();

alter table public.charges add column sale_id uuid references public.service_sales (id) on delete cascade;
create index charges_sale on public.charges (sale_id) where sale_id is not null;

-- Sell: one sale, one charge per student, named in the family's language.
-- s = {name: {he, ru, en}, amount, sold_on?, comment?}
create function public.sell_service(s jsonb, student_ids uuid[]) returns uuid
language plpgsql set search_path = '' as $$
declare
  sid uuid;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  if coalesce(array_length(student_ids, 1), 0) = 0 then raise exception 'choose at least one student'; end if;
  insert into public.service_sales (name, amount, sold_on, comment)
  values (s -> 'name', (s ->> 'amount')::numeric, coalesce(nullif(s ->> 'sold_on', '')::date, current_date), btrim(coalesce(s ->> 'comment', '')))
  returning id into sid;
  insert into public.charges (student_id, kind, day, description, list_amount, amount, comment, sale_id)
  select st.id, 'service', ss.sold_on,
         coalesce(nullif(btrim(ss.name ->> coalesce(c.lang, 'he')), ''), nullif(btrim(ss.name ->> 'he'), ''), nullif(btrim(ss.name ->> 'ru'), ''), btrim(ss.name ->> 'en')),
         ss.amount, ss.amount, ss.comment, ss.id
  from public.students st
  join public.clients c on c.id = st.client_id
  cross join public.service_sales ss
  where ss.id = sid and st.id = any (student_ids);
  return sid;
end $$;
revoke all on function public.sell_service(jsonb, uuid[]) from public, anon;
grant execute on function public.sell_service(jsonb, uuid[]) to authenticated;
