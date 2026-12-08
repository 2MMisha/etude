-- Notifications open the right place (owner, 2026-12-08). The tap itself is fixed in the
-- apps (src/lib/pushClick.ts); here the payment reminder: it opened the Schedule tab and
-- also went to students with their own login, who see no payments. Now it goes to the
-- account holder only and opens the account (/student/family/), where the payments are.
-- The texts are unchanged (copied from 20261206000000_family_money.sql). ASCII only.

create or replace function public.debt_reminders(on_day date default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  d date := coalesce(on_day, (now() at time zone 'Asia/Jerusalem')::date);
  cfg jsonb := coalesce((select value from public.settings where id = 'payment_reminder'), '{"day": 1, "before": 3, "after": 7}');
  pay_day int := least(greatest(coalesce((cfg ->> 'day')::int, 1), 1), 28);
  due date;
  kind text;
  r record;
  amt text;
  sent int := 0;
  msg jsonb;
  lg text;
begin
  -- The payment day this run is about: this month's or next month's.
  foreach due in array array[make_date(extract(year from d)::int, extract(month from d)::int, pay_day),
                             (make_date(extract(year from d)::int, extract(month from d)::int, pay_day) + interval '1 month')::date,
                             (make_date(extract(year from d)::int, extract(month from d)::int, pay_day) - interval '1 month')::date] loop
    kind := case when d = due - coalesce((cfg ->> 'before')::int, 3) then 'before'
                 when d = due + coalesce((cfg ->> 'after')::int, 7) then 'after' end;
    exit when kind is not null;
  end loop;
  if kind is null then return 0; end if;
  for r in
    select c.id, c.user_id, c.lang, b.balance from public.clients c join public.client_balances b on b.client_id = c.id
    where c.user_id is not null and c.approved and not c.archived and b.balance > 0
  loop
    amt := trim(to_char(r.balance, 'FM999999990.##'));
    amt := rtrim(amt, '.');
    lg := case when r.lang in ('he', 'ru', 'en') then r.lang else 'he' end;
    msg := case kind when 'before' then jsonb_build_object('he', jsonb_build_array(U&'\05EA\05D6\05DB\05D5\05E8\05EA \05EA\05E9\05DC\05D5\05DD', replace(replace(U&'\05DC\05EA\05E9\05DC\05D5\05DD {a} \20AA \05E2\05D3 \05D4-{d} \05D1\05D7\05D5\05D3\05E9. \05D4\05E4\05E8\05D8\05D9\05DD \05D1\05D0\05D6\05D5\05E8 \05D4\05D0\05D9\05E9\05D9.', '{a}', amt), '{d}', pay_day::text)), 'ru', jsonb_build_array(U&'\041D\0430\043F\043E\043C\0438\043D\0430\043D\0438\0435 \043E\0431 \043E\043F\043B\0430\0442\0435', replace(replace(U&'\041A \043E\043F\043B\0430\0442\0435 {a} \20AA \0434\043E {d} \0447\0438\0441\043B\0430. \041F\043E\0434\0440\043E\0431\043D\043E\0441\0442\0438 \2014 \0432 \043A\0430\0431\0438\043D\0435\0442\0435.', '{a}', amt), '{d}', pay_day::text)), 'en', jsonb_build_array('Payment reminder', replace(replace(U&'{a} \20AA to pay by day {d} of the month. Details in your account.', '{a}', amt), '{d}', pay_day::text))) else jsonb_build_object('he', jsonb_build_array(U&'\05D4\05EA\05E9\05DC\05D5\05DD \05D1\05D0\05D9\05D7\05D5\05E8', replace(replace(U&'\05D8\05E8\05DD \05E9\05D5\05DC\05DE\05D5 {a} \20AA. \05E0\05D0 \05DC\05D4\05E1\05D3\05D9\05E8 \05D0\05EA \05D4\05EA\05E9\05DC\05D5\05DD. \05D4\05E4\05E8\05D8\05D9\05DD \05D1\05D0\05D6\05D5\05E8 \05D4\05D0\05D9\05E9\05D9.', '{a}', amt), '{d}', pay_day::text)), 'ru', jsonb_build_array(U&'\041E\043F\043B\0430\0442\0430 \043F\0440\043E\0441\0440\043E\0447\0435\043D\0430', replace(replace(U&'\041D\0435 \043E\043F\043B\0430\0447\0435\043D\043E {a} \20AA. \041F\043E\0436\0430\043B\0443\0439\0441\0442\0430, \043E\043F\043B\0430\0442\0438\0442\0435. \041F\043E\0434\0440\043E\0431\043D\043E\0441\0442\0438 \2014 \0432 \043A\0430\0431\0438\043D\0435\0442\0435.', '{a}', amt), '{d}', pay_day::text)), 'en', jsonb_build_array('Payment overdue', replace(replace(U&'{a} \20AA is still unpaid. Please pay. Details in your account.', '{a}', amt), '{d}', pay_day::text))) end;
    -- To the account holder only (a student's own login sees no payments), opening the account.
    perform public.push_users(array[r.user_id], lg, msg -> lg ->> 0, msg -> lg ->> 1, 'https://etude.ristar.co/student/family/');
    sent := sent + 1;
  end loop;
  return sent;
end $$;
revoke all on function public.debt_reminders(date) from public, anon, authenticated;
