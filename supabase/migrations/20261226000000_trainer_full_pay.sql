-- A private lesson can pay its trainer the full rate whatever the students are
-- charged after discounts (owner, 2026-11-29: the directors' sons take lessons
-- for free and the trainer is still paid in full). A tick in the lesson card.
-- ASCII only.

alter table public.lessons add column trainer_full boolean not null default false;

create or replace function public.lesson_earning(lid uuid) returns numeric
language sql stable set search_path = '' as $$
  select case when l.trainer_full or coalesce(l.price, 0) = 0 then l.trainer_pay else
    round(l.trainer_pay * least(1, greatest(0, (
      case when exists (select 1 from public.charges c where c.lesson_id = l.id)
        then (select sum(c.amount) from public.charges c where c.lesson_id = l.id)
        else (select coalesce(sum(greatest(0, (l.price / n.n) * (1 - ls.discount_pct / 100) - ls.discount_ils)), 0)
              from public.lesson_students ls where ls.lesson_id = l.id)
      end
      + case when l.guest_name <> '' then l.price / n.n else 0 end
    ) / l.price)), 2) end
  from public.lessons l
  cross join lateral (select greatest(1, count(*) + case when l.guest_name = '' then 0 else 1 end) as n
                      from public.lesson_students y where y.lesson_id = l.id) n
  where l.id = lid;
$$;
revoke all on function public.lesson_earning(uuid) from public, anon;
grant execute on function public.lesson_earning(uuid) to authenticated;
