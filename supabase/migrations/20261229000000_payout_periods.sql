-- A trainer payout covers a period (owner, 2026-12-05): the Trainers tab shows, per
-- payout, the lessons and group classes of that trainer between the two dates, how
-- many and how long. Payouts made before get the period since the trainer's
-- previous payout (or since 1 November 2026, when trainer pay started) up to the
-- day it was made. ASCII only.

alter table public.trainer_payouts add column period_from date, add column period_to date;

update public.trainer_payouts p set period_from = x.d1, period_to = p.paid_on
from (
  select id, least(paid_on, coalesce(lag(paid_on) over (partition by trainer_id order by paid_on, created_at) + 1, date '2026-11-01')) as d1
  from public.trainer_payouts
) x
where x.id = p.id;

alter table public.trainer_payouts add constraint payout_period check (period_from <= period_to);
