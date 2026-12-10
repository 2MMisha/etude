-- "canceling statement due to statement timeout" (owner's phone, 2026-12-09).
-- Every staff-only policy said `is_staff()`, which Postgres ran again for every row it looked at,
-- inside every per-client and per-lesson subquery: client_balances took 4 s and trainer_balances
-- 3.6 s for 61 clients, and screens asking at once crossed Supabase's 8 s limit.
-- `(select public.is_staff())` is the same rule, checked once per query.
-- Rewrites each public policy in place: same name, command, roles and meaning.
do $$
declare
  r record;
  fix text := '(select public.is_staff())';
  pat text := '(public\.)?is_staff\(\)';
  q text;
begin
  for r in
    select tablename, policyname, qual, with_check from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') ~ pat or coalesce(with_check, '') ~ pat)
      and coalesce(qual, '') || coalesce(with_check, '') !~* 'select (public\.)?is_staff'
  loop
    q := format('alter policy %I on public.%I', r.policyname, r.tablename);
    if r.qual is not null then q := q || ' using (' || regexp_replace(r.qual, pat, fix, 'g') || ')'; end if;
    if r.with_check is not null then q := q || ' with check (' || regexp_replace(r.with_check, pat, fix, 'g') || ')'; end if;
    execute q;
  end loop;
end $$;
