-- Staff notifications from the CRM (2026-12-29). Staff hear about sign-ups, payments, new families,
-- questions on forms, trainers' lessons, and get two daily summaries, each kind switchable per person.
-- Sending has one place now, push_http: it trims the key (a key stored with a line break made
-- OneSignal refuse every push) and keeps pg_net's request id, so push_check can write into
-- push_log what OneSignal actually answered. ASCII only.

alter table public.push_log add column request_id bigint, add column answer text not null default '';
alter table public.profiles add column push_off text[] not null default '{}'
  constraint push_off_kinds check (push_off <@ array['signups', 'payments', 'families', 'trainers', 'digest']::text[]);

-- The only place that reads a OneSignal key and calls pg_net. Never raises for a failed send.
create function public.push_http(app text, payload jsonb, out request_id bigint, out why text)
language plpgsql security definer set search_path = '' as $$
declare
  app_id text := case app when 'students' then '064969bd-2602-4775-b49a-7b60231111d5' when 'trainers' then '4fba65f7-ea3b-4ab1-800a-6a2e2348d176' when 'crm' then '5f37a006-d50c-4211-83fc-ccc4103a00cd' end;
  key_name text := case app when 'students' then 'onesignal_rest_key' when 'trainers' then 'onesignal_trainers_rest_key' when 'crm' then 'onesignal_crm_rest_key' end;
  rest_key text;
begin
  why := '';
  if app_id is null then raise exception 'unknown app %', app; end if;
  begin
    if to_regclass('vault.decrypted_secrets') is not null
       and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname = 'http_post') then
      execute 'select btrim(decrypted_secret, E'' \t\r\n'') from vault.decrypted_secrets where name = $1 limit 1' into rest_key using key_name;
      if coalesce(rest_key, '') = '' then
        why := 'no ' || key_name || ' in vault';
      else
        execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        into request_id
        using 'https://api.onesignal.com/notifications?c=push',
          payload || jsonb_build_object('app_id', app_id, 'target_channel', 'push'),
          jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Key ' || rest_key);
      end if;
    else
      why := 'no pg_net or vault';
    end if;
  exception when others then
    why := sqlerrm;
  end;
end $$;

create or replace function public.push_send(app text, target jsonb, head jsonb, body jsonb, url text, log_users uuid[] default '{}', log_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select * into r from public.push_http(app, jsonb_build_object('headings', head, 'contents', body, 'url', url) || target);
  insert into public.push_log (user_ids, lang, title, body, sent, request_id, note)
  values (coalesce(log_users, '{}'), 'ru', coalesce(head ->> 'ru', head ->> 'en', ''), coalesce(body ->> 'ru', body ->> 'en', ''),
          r.request_id is not null, r.request_id, concat_ws(' ', app || ': ' || log_note, nullif(r.why, '')));
end $$;

create or replace function public.push_users(users uuid[], lang text, title text, body text, url text default 'https://etude.ristar.co/student/#home') returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if coalesce(array_length(users, 1), 0) = 0 then return; end if;
  select * into r from public.push_http('students', jsonb_build_object(
    'include_aliases', jsonb_build_object('external_id', to_jsonb(users)),
    'headings', jsonb_build_object('en', title),
    'contents', jsonb_build_object('en', body),
    'url', url));
  insert into public.push_log (user_ids, lang, title, body, sent, request_id, note)
  values (users, lang, title, body, r.request_id is not null, r.request_id, regexp_replace(r.why, '^no onesignal_rest_key in vault$', 'no key in vault'));
end $$;

create or replace function public.push_everyone(title jsonb, body jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select * into r from public.push_http('students', jsonb_build_object(
    'included_segments', jsonb_build_array('Total Subscriptions'),
    'headings', title, 'contents', body,
    'url', 'https://etude.ristar.co/student/#home'));
  insert into public.push_log (user_ids, lang, title, body, sent, request_id, note)
  values ('{}', 'all', title ->> 'en', body ->> 'en', r.request_id is not null, r.request_id, regexp_replace(r.why, '^no onesignal_rest_key in vault$', 'no key in vault'));
end $$;

create or replace function public.payout_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t_name text;
  slug text;
  amt text := case when new.amount = trunc(new.amount) then trunc(new.amount)::text else new.amount::text end || ' ' || U&'\20AA';
  period text := '';
  note text := btrim(coalesce(new.comment, ''));
  req bigint;
  why text := '';
  head jsonb;
  body jsonb;
begin
  select full_name into t_name from public.trainers where id = new.trainer_id;
  -- the same slug as slugify() in src/lib/calendar.ts for plain names
  slug := btrim(regexp_replace(lower(coalesce(t_name, '')), '[^[:alnum:]]+', '-', 'g'), '-');
  if new.period_from is not null then
    period := to_char(new.period_from, 'DD.MM') || '-' || to_char(new.period_to, 'DD.MM.YYYY');
  end if;
  head := jsonb_build_object('en', 'Payout: ' || amt, 'ru', U&'\0412\044B\043F\043B\0430\0442\0430: ' || amt, 'he', U&'\05EA\05E9\05DC\05D5\05DD: ' || amt);
  body := jsonb_build_object(
    'en', 'You were paid ' || amt || case when period <> '' then ' for ' || period else '' end || '.' || case when note <> '' then E'\n' || note else '' end,
    'ru', U&'\0412\0430\043C \0432\044B\043F\043B\0430\0447\0435\043D\043E ' || amt || case when period <> '' then U&' \0437\0430 ' || period else '' end || '.' || case when note <> '' then E'\n' || note else '' end,
    'he', U&'\05E9\05D5\05DC\05DD \05DC\05DA ' || amt || case when period <> '' then U&' \05E2\05D1\05D5\05E8 ' || period else '' end || '.' || case when note <> '' then E'\n' || note else '' end);
  if slug = '' then
    why := 'trainer has no name';
  else
    select r.request_id, r.why into req, why from public.push_http('trainers', jsonb_build_object(
      'filters', jsonb_build_array(jsonb_build_object('field', 'tag', 'key', 'page', 'relation', '=', 'value', slug)),
      'headings', head,
      'contents', body,
      'url', 'https://etude.ristar.co/trainers/me/')) r;
  end if;
  -- push_log keeps every attempt (staff can read it); the trainer's login, if any, as the address.
  insert into public.push_log (user_ids, lang, title, body, sent, request_id, note)
  values (coalesce((select array[user_id] from public.trainers where id = new.trainer_id and user_id is not null), '{}'),
          'ru', head ->> 'ru', body ->> 'ru', req is not null, req, concat_ws(' ', 'trainer page ' || slug, nullif(why, '')));
  return new;
end $$;

-- What OneSignal answered. sent only meant "handed to pg_net" until this has looked.
create function public.push_check() returns int
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  msg_id text;
  verdict text;
  n int := 0;
begin
  if to_regclass('net._http_response') is null then return 0; end if;
  for r in execute 'select l.id, h.status_code, h.content::text as content, h.timed_out, h.error_msg
      from public.push_log l join net._http_response h on h.id = l.request_id where l.answer = '''' order by l.id'
  loop
    begin
      msg_id := r.content::jsonb ->> 'id';
    exception when others then
      msg_id := null;
    end;
    verdict := case
      when r.status_code = 200 and msg_id <> '' then 'ok'
      when r.status_code = 200 and msg_id = '' then 'nobody'
      else coalesce(nullif(concat_ws(' ', r.status_code, left(coalesce(nullif(r.content, ''), r.error_msg), 200)), ''),
                    case when r.timed_out then 'timeout' else 'no answer' end)
    end;
    update public.push_log set answer = verdict, sent = (verdict = 'ok') where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- To the staff ----------

-- The CRM's own OneSignal app once its key is in the vault, the trainers' app until then.
create function public.staff_app() returns text
language plpgsql security definer set search_path = '' as $$
declare found boolean := false;
begin
  if to_regclass('vault.decrypted_secrets') is not null then
    execute 'select exists (select 1 from vault.decrypted_secrets where name = ''onesignal_crm_rest_key'' and btrim(decrypted_secret, E'' \t\r\n'') <> '''')' into found;
  end if;
  return case when found then 'crm' else 'trainers' end;
end $$;

-- "120 (shekel sign)", without trailing zeros, as in payment_push.
create function public.shekels(amount numeric) returns text
language sql immutable set search_path = '' as $$
  select rtrim(rtrim(to_char(amount, 'FM999999990.00'), '0'), '.') || U&' \20AA';
$$;

drop function public.push_staff(jsonb, jsonb, text);
create function public.push_staff(kind text, head jsonb, body jsonb, url text default 'https://etude.ristar.co/crm/') returns void
language plpgsql security definer set search_path = '' as $$
declare users uuid[];
begin
  users := array(select p.id from public.profiles p
                 where p.active and p.roles && array['owner', 'admin']::public.app_role[] and p.id is distinct from (select auth.uid())
                   and not kind = any (p.push_off));
  if coalesce(array_length(users, 1), 0) = 0 then return; end if;
  perform public.push_send(public.staff_app(), jsonb_build_object('include_aliases', jsonb_build_object('external_id', to_jsonb(users))),
    head, body, url, users, 'staff');
exception when others then
  raise warning 'push_staff: %', sqlerrm; -- a notification never undoes the change that caused it
end $$;

create or replace function public.lesson_new_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.lessons;
  coach text;
begin
  select * into l from public.lessons where id = new.id;
  if l.id is null or not public.is_ahead(l.held_on) or l.status not in ('planned', 'requested') then return null; end if;
  if l.trainer_id is not distinct from public.my_trainer_id() then
    select full_name into coach from public.trainers where id = l.trainer_id;
    perform public.push_staff('trainers', 
      case when l.status = 'requested'
        then public.t3(U&'\05D1\05E7\05E9\05D4 \05DC\05E9\05D9\05E2\05D5\05E8 \05E4\05E8\05D8\05D9', U&'\0422\0440\0435\043D\0435\0440 \043F\0440\043E\0441\0438\0442 \0443\0440\043E\043A', 'A trainer asks for a lesson')
        else public.t3(U&'\05DE\05D0\05DE\05DF \05D4\05D5\05E1\05D9\05E3 \05E9\05D9\05E2\05D5\05E8', U&'\0422\0440\0435\043D\0435\0440 \0434\043E\0431\0430\0432\0438\043B \0443\0440\043E\043A', 'A trainer added a lesson') end,
      public.lesson_line(l, coach || ': '),
      'https://etude.ristar.co/crm/#/lessons/' || l.held_on);
  elsif l.status = 'planned' then
    perform public.push_trainer(l.trainer_id, public.t3(U&'\05E9\05D9\05E2\05D5\05E8 \05E4\05E8\05D8\05D9 \05D7\05D3\05E9', U&'\041D\043E\0432\044B\0439 \0447\0430\0441\0442\043D\044B\0439 \0443\0440\043E\043A', 'New private lesson'), public.lesson_line(l));
  end if;
  return null;
end $$;

create or replace function public.lesson_request_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.lessons;
  coach text;
  what jsonb;
begin
  select * into l from public.lessons where id = new.lesson_id;
  if l.id is null then return null; end if;
  what := case when new.kind = 'move'
    then public.t3(U&'\05D4\05D6\05D6\05D4 \05DC-' || public.when_text(new.new_date, new.new_time), U&'\043F\0435\0440\0435\043D\043E\0441 \043D\0430 ' || public.when_text(new.new_date, new.new_time), 'move to ' || public.when_text(new.new_date, new.new_time))
    else public.t3(U&'\05D1\05D9\05D8\05D5\05DC', U&'\043E\0442\043C\0435\043D\0430', 'cancel') end;
  if tg_op = 'INSERT' and new.status = 'pending' then
    select full_name into coach from public.trainers where id = l.trainer_id;
    perform public.push_staff('trainers', public.t3(U&'\05D1\05E7\05E9\05D4 \05DE\05DE\05D0\05DE\05DF', U&'\0417\0430\043F\0440\043E\0441 \0442\0440\0435\043D\0435\0440\0430', 'Trainer request'),
      public.t3(coach || ': ' || (what ->> 'he') || ', ' || public.when_text(l.held_on, l.start_time),
                coach || ': ' || (what ->> 'ru') || ', ' || public.when_text(l.held_on, l.start_time),
                coach || ': ' || (what ->> 'en') || ', ' || public.when_text(l.held_on, l.start_time)),
      'https://etude.ristar.co/crm/#/lessons/' || l.held_on);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('approved', 'rejected') then
    perform public.push_trainer(l.trainer_id,
      case when new.status = 'approved' then public.t3(U&'\05D4\05D1\05E7\05E9\05D4 \05D0\05D5\05E9\05E8\05D4', U&'\041F\0440\043E\0441\044C\0431\0430 \043E\0434\043E\0431\0440\0435\043D\0430', 'Request approved')
           else public.t3(U&'\05D4\05D1\05E7\05E9\05D4 \05E0\05D3\05D7\05EA\05D4', U&'\041F\0440\043E\0441\044C\0431\0430 \043E\0442\043A\043B\043E\043D\0435\043D\0430', 'Request declined') end,
      public.t3((what ->> 'he') || ', ' || (public.lesson_line(l) ->> 'he'),
                (what ->> 'ru') || ', ' || (public.lesson_line(l) ->> 'ru'),
                (what ->> 'en') || ', ' || (public.lesson_line(l) ->> 'en')));
  end if;
  return null;
end $$;

create or replace function public.family_waiting_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.online and not new.approved then
    perform public.push_staff('families', public.t3(U&'\05DE\05E9\05E4\05D7\05D4 \05D7\05D3\05E9\05D4 \05DE\05DE\05EA\05D9\05E0\05D4', U&'\041D\043E\0432\0430\044F \0441\0435\043C\044C\044F \0436\0434\0451\0442 \043F\043E\0434\0442\0432\0435\0440\0436\0434\0435\043D\0438\044F', 'New family waiting'),
      public.t3(new.full_name, new.full_name, new.full_name), 'https://etude.ristar.co/crm/#/client/' || new.id || '/reg');
  end if;
  return null;
end $$;

-- An online sign-up, told at the end of the transaction so a partner and guests are counted.
create or replace function public.entry_staff_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  x public.entries;
  e public.events;
  who text;
  line text;
  taken int;
  head jsonb;
  body jsonb := '{}';
  lg text;
begin
  if public.is_staff() then return null; end if;
  select * into x from public.entries where id = new.id;
  if x.id is null or x.partner_of is not null then return null; end if;
  select * into e from public.events where id = x.event_id;
  select coalesce(nullif(x.guest_name, ''), (select full_name from public.students where id = x.student_id), '') into who;
  line := concat_ws(': ', coalesce(e.title, public.when_text(x.held_on, null)), who);
  select coalesce(sum(seats), 0) into taken from public.entries where event_id = x.event_id and not waiting;
  head := case when x.waiting then public.t3(U&'\05D4\05E8\05E9\05DE\05D4 \05D7\05D3\05E9\05D4 \05DC\05E8\05E9\05D9\05DE\05EA \05D4\05DE\05EA\05E0\05D4', U&'\041D\043E\0432\0430\044F \0437\0430\043F\0438\0441\044C \0432 \043B\0438\0441\0442 \043E\0436\0438\0434\0430\043D\0438\044F', 'New waiting list sign-up') else public.t3(U&'\05D4\05E8\05E9\05DE\05D4 \05D7\05D3\05E9\05D4 \05DC\05DE\05D0\05E1\05D8\05E8 \05E7\05DC\05D0\05E1', U&'\041D\043E\0432\0430\044F \0437\0430\043F\0438\0441\044C \043D\0430 \043C\0430\0441\0442\0435\0440-\043A\043B\0430\0441\0441', 'New master class sign-up') end;
  foreach lg in array array['he', 'ru', 'en'] loop
    body := body || jsonb_build_object(lg, concat_ws(E'\n', line,
      case
        when e.id is null then null
        when e.capacity is not null then replace(replace(public.t3(U&'\05DE\05E7\05D5\05DE\05D5\05EA \05EA\05E4\05D5\05E1\05D9\05DD: {n} \05DE\05EA\05D5\05DA {max}', U&'\0417\0430\043D\044F\0442\043E \043C\0435\0441\0442: {n} \0438\0437 {max}', 'Places taken: {n} of {max}') ->> lg, '{n}', taken::text), '{max}', e.capacity::text)
        else replace(public.t3(U&'\05E0\05E8\05E9\05DE\05D5: {n}', U&'\0417\0430\043F\0438\0441\0430\043D\043E: {n}', 'Signed up: {n}') ->> lg, '{n}', taken::text)
      end));
  end loop;
  perform public.push_staff('signups', head, body, 'https://etude.ristar.co/crm/#/lessons/' || x.held_on);
  return null;
exception when others then
  raise warning 'entry_staff_push: %', sqlerrm;
  return null;
end $$;
drop trigger entry_staff_push on public.entries;
create constraint trigger entry_staff_push after insert on public.entries
  deferrable initially deferred for each row execute function public.entry_staff_push();

-- A payment, a refund, a cancelled payment.
create function public.payment_staff_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c public.clients;
  staff text;
  amt text;
  who text;
  head jsonb := '{}';
  body jsonb := '{}';
  lg text;
begin
  if tg_op = 'INSERT' then
    if new.voided then return null; end if;
  elsif not (new.voided and not old.voided) then
    return null;
  end if;
  amt := public.shekels(abs(new.amount));
  select * into c from public.clients where id = new.client_id;
  select nullif(btrim(full_name), '') into staff from public.profiles where id = (select auth.uid());
  foreach lg in array array['he', 'ru', 'en'] loop
    head := head || jsonb_build_object(lg, replace(
      case when tg_op = 'UPDATE' then public.t3(U&'\05D4\05EA\05E9\05DC\05D5\05DD \05D1\05D5\05D8\05DC: {amount}', U&'\041E\043F\043B\0430\0442\0430 \043E\0442\043C\0435\043D\0435\043D\0430: {amount}', 'Payment cancelled: {amount}') when new.amount < 0 then public.t3(U&'\05D4\05D7\05D6\05E8: {amount}', U&'\0412\043E\0437\0432\0440\0430\0442: {amount}', 'Refund: {amount}') else public.t3(U&'\05EA\05E9\05DC\05D5\05DD: {amount}', U&'\041E\043F\043B\0430\0442\0430: {amount}', 'Payment: {amount}') end ->> lg, '{amount}', amt));
    who := case
      when new.client_id is null then concat_ws(', ', nullif(new.payer_name, ''), nullif(new.what, ''))
      when lg = 'he' then c.full_name
      else coalesce(nullif(c.full_name_en, ''), c.full_name)
    end;
    body := body || jsonb_build_object(lg, concat_ws(E'\n',
      concat_ws(', ', nullif(who, ''), case new.method
        when 'cash' then public.t3(U&'\05DE\05D6\05D5\05DE\05DF', U&'\043D\0430\043B\0438\0447\043D\044B\0435', 'cash') when 'transfer' then public.t3(U&'\05D4\05E2\05D1\05E8\05D4 \05D1\05E0\05E7\05D0\05D9\05EA', U&'\0431\0430\043D\043A\043E\0432\0441\043A\0438\0439 \043F\0435\0440\0435\0432\043E\0434', 'bank transfer') when 'bit' then public.t3(U&'\05D1\05D9\05D8', 'Bit', 'Bit')
        when 'cheque' then public.t3(U&'\05E6''\05E7', U&'\0431\0430\043D\043A\043E\0432\0441\043A\0438\0439 \0447\0435\043A', 'cheque') when 'standing_order' then public.t3(U&'\05D4\05D5\05E8\05D0\05EA \05E7\05D1\05E2', U&'\043F\043E\0441\0442\043E\044F\043D\043D\043E\0435 \043F\043E\0440\0443\0447\0435\043D\0438\0435', 'standing order') end ->> lg),
      case
        when tg_op = 'UPDATE' then replace(public.t3(U&'\05E1\05D9\05D1\05D4: {reason}', U&'\041F\0440\0438\0447\0438\043D\0430: {reason}', 'Reason: {reason}') ->> lg, '{reason}', new.void_reason)
        when new.amount < 0 then replace(public.t3(U&'\05E1\05D9\05D1\05D4: {reason}', U&'\041F\0440\0438\0447\0438\043D\0430: {reason}', 'Reason: {reason}') ->> lg, '{reason}', new.comment)
      end,
      replace(public.t3(U&'\05E0\05E8\05E9\05DD \05D1-CRM: {staff}', U&'\0417\0430\043F\0438\0441\0430\043D\043E \0432 CRM: {staff}', 'Recorded by: {staff}') ->> lg, '{staff}', staff))); -- replace() of an unknown name is null: the line is left out
  end loop;
  perform public.push_staff('payments', head, body,
    'https://etude.ristar.co/crm/#/' || case when new.client_id is null then 'receipt/' || new.id else 'client/' || new.client_id || '/pay' end);
  return null;
exception when others then
  raise warning 'payment_staff_push: %', sqlerrm;
  return null;
end $$;
create trigger payment_staff_push after insert or update of voided on public.payments
  for each row execute function public.payment_staff_push();

-- A family asked to be contacted on a form. The student's name only: nothing about the form or the answers.
create function public.form_contact_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s public.students;
  body jsonb := '{}';
  lg text;
begin
  if new.answers ->> '_ask' is distinct from '1' then return null; end if;
  select * into s from public.students where id = new.student_id;
  foreach lg in array array['he', 'ru', 'en'] loop
    body := body || jsonb_build_object(lg, replace(public.t3(U&'{student}: \05D9\05E9 \05E9\05D0\05DC\05D4 \05DC\05D2\05D1\05D9 \05D4\05DE\05E1\05DE\05DB\05D9\05DD', U&'{student}: \0435\0441\0442\044C \0432\043E\043F\0440\043E\0441 \043F\043E \0434\043E\043A\0443\043C\0435\043D\0442\0430\043C', '{student}: there is a question about the documents') ->> lg, '{student}',
      case when lg = 'he' then s.full_name else coalesce(nullif(s.full_name_en, ''), s.full_name) end));
  end loop;
  perform public.push_staff('families', public.t3(U&'\05E6\05E8\05D9\05DA \05DC\05D9\05E6\05D5\05E8 \05E7\05E9\05E8 \05E2\05DD \05D4\05DE\05E9\05E4\05D7\05D4', U&'\041D\0443\0436\043D\043E \0441\0432\044F\0437\0430\0442\044C\0441\044F \0441 \0441\0435\043C\044C\0451\0439', 'Please contact the family'), body, 'https://etude.ristar.co/crm/#/client/' || s.client_id || '/reg');
  return null;
exception when others then
  raise warning 'form_contact_push: %', sqlerrm;
  return null;
end $$;
create trigger form_contact_push after insert on public.student_forms for each row execute function public.form_contact_push();

-- The day in the morning (9:00 in Israel) and in the evening (21:00). Empty lines are left out,
-- an empty summary is not sent. which = 'morning' | 'evening'; null = by the hour.
create function public.staff_digest(which text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Jerusalem')::date;
  hr int := extract(hour from now() at time zone 'Asia/Jerusalem');
  classes int; lessons int; events int; rentals int; families int; requests int; signups int; paid int;
  owed numeric; money numeric;
  born_he text; born_en text;
  body jsonb := '{}';
  lg text;
begin
  which := coalesce(which, case hr when 9 then 'morning' when 21 then 'evening' end);
  if which = 'morning' then
    select count(*) into classes from public.group_classes_between(today, today) g where not g.cancelled;
    select count(*) into lessons from public.lessons where held_on = today and status = 'planned';
    select count(*) into events from public.events where held_on = today;
    select count(*) into rentals from public.rentals where held_on = today;
    select string_agg(split_part(btrim(s.full_name), ' ', 1), ', ' order by s.full_name),
           string_agg(coalesce(nullif(split_part(btrim(s.full_name_en), ' ', 1), ''), split_part(btrim(s.full_name), ' ', 1)), ', ' order by s.full_name)
      into born_he, born_en
    from public.students s join public.clients c on c.id = s.client_id
    where s.birth_date is not null and not s.archived and not c.archived and c.approved
      and extract(day from s.birth_date) = extract(day from today) and extract(month from s.birth_date) = extract(month from today);
    select count(*) into families from public.clients where online and not approved and not archived;
    select (select count(*) from public.lesson_requests where status = 'pending')
         + (select count(*) from public.lessons where status = 'requested') into requests;
    select coalesce(sum(balance), 0) into owed from public.client_balances where balance > 0;
    foreach lg in array array['he', 'ru', 'en'] loop
      body := body || jsonb_build_object(lg, concat_ws(E'\n',
        case when classes > 0 then replace(public.t3(U&'\05E9\05D9\05E2\05D5\05E8\05D9 \05E7\05D1\05D5\05E6\05D4: {n}', U&'\0413\0440\0443\043F\043F\043E\0432\044B\0445 \0437\0430\043D\044F\0442\0438\0439: {n}', 'Group classes: {n}') ->> lg, '{n}', classes::text) end,
        case when lessons > 0 then replace(public.t3(U&'\05E9\05D9\05E2\05D5\05E8\05D9\05DD \05E4\05E8\05D8\05D9\05D9\05DD: {n}', U&'\0418\043D\0434\0438\0432\0438\0434\0443\0430\043B\044C\043D\044B\0445 \0443\0440\043E\043A\043E\0432: {n}', 'Private lessons: {n}') ->> lg, '{n}', lessons::text) end,
        case when events > 0 then replace(public.t3(U&'\05DE\05D0\05E1\05D8\05E8 \05E7\05DC\05D0\05E1\05D9\05DD: {n}', U&'\041C\0430\0441\0442\0435\0440-\043A\043B\0430\0441\0441\043E\0432: {n}', 'Master classes: {n}') ->> lg, '{n}', events::text) end,
        case when rentals > 0 then replace(public.t3(U&'\05D4\05E9\05DB\05E8\05EA \05D0\05D5\05DC\05DE\05D5\05EA: {n}', U&'\0410\0440\0435\043D\0434\0430 \0437\0430\043B\043E\0432: {n}', 'Hall rentals: {n}') ->> lg, '{n}', rentals::text) end,
        replace(public.t3(U&'\05D9\05DE\05D9 \05D4\05D5\05DC\05D3\05EA: {names}', U&'\0414\043D\0438 \0440\043E\0436\0434\0435\043D\0438\044F: {names}', 'Birthdays: {names}') ->> lg, '{names}', case when lg = 'he' then born_he else born_en end),
        case when families > 0 then replace(public.t3(U&'\05DE\05E9\05E4\05D7\05D5\05EA \05DE\05DE\05EA\05D9\05E0\05D5\05EA \05DC\05D0\05D9\05E9\05D5\05E8: {n}', U&'\0421\0435\043C\0435\0439 \0436\0434\0443\0442 \043F\043E\0434\0442\0432\0435\0440\0436\0434\0435\043D\0438\044F: {n}', 'Families waiting for approval: {n}') ->> lg, '{n}', families::text) end,
        case when requests > 0 then replace(public.t3(U&'\05D1\05E7\05E9\05D5\05EA \05DE\05D0\05DE\05E0\05D9\05DD: {n}', U&'\0417\0430\043F\0440\043E\0441\043E\0432 \043E\0442 \0442\0440\0435\043D\0435\0440\043E\0432: {n}', 'Trainers'' requests: {n}') ->> lg, '{n}', requests::text) end,
        case when owed > 0 then replace(public.t3(U&'\05D7\05D5\05D1\05D5\05EA \05D4\05DE\05E9\05E4\05D7\05D5\05EA \05D1\05E1\05DA \05D4\05DB\05D5\05DC: {amount}', U&'\0414\043E\043B\0433\0438 \0441\0435\043C\0435\0439 \0432\0441\0435\0433\043E: {amount}', 'Owed by families in total: {amount}') ->> lg, '{amount}', public.shekels(owed)) end));
    end loop;
    if body ->> 'en' = '' then return false; end if;
    perform public.push_staff('digest', public.t3(U&'\05D4\05D9\05D5\05DD \05D1\05E1\05D8\05D5\05D3\05D9\05D5', U&'\0421\0435\0433\043E\0434\043D\044F \0432 \0441\0442\0443\0434\0438\0438', 'Today at the studio'), body, 'https://etude.ristar.co/crm/#/dashboard');
  elsif which = 'evening' then
    select count(*), coalesce(sum(amount), 0) into paid, money from public.payments
    where not voided and (created_at at time zone 'Asia/Jerusalem')::date = today;
    select count(*) into signups from public.entries where online and (created_at at time zone 'Asia/Jerusalem')::date = today;
    if paid = 0 and signups = 0 then return false; end if;
    foreach lg in array array['he', 'ru', 'en'] loop
      body := body || jsonb_build_object(lg, concat_ws(E'\n',
        case when paid > 0 then replace(replace(public.t3(U&'\05D4\05EA\05E7\05D1\05DC: {amount} (\05EA\05E9\05DC\05D5\05DE\05D9\05DD: {n})', U&'\041F\043E\043B\0443\0447\0435\043D\043E: {amount} (\043E\043F\043B\0430\0442: {n})', 'Received: {amount} (payments: {n})') ->> lg, '{amount}', public.shekels(money)), '{n}', paid::text) end,
        case when signups > 0 then replace(public.t3(U&'\05D4\05E8\05E9\05DE\05D5\05EA \05D7\05D3\05E9\05D5\05EA: {n}', U&'\041D\043E\0432\044B\0445 \0437\0430\043F\0438\0441\0435\0439: {n}', 'New sign-ups: {n}') ->> lg, '{n}', signups::text) end));
    end loop;
    perform public.push_staff('digest', public.t3(U&'\05D4\05D9\05D5\05DD \05D1\05DE\05E1\05E4\05E8\05D9\05DD', U&'\0414\0435\043D\044C \0432 \0446\0438\0444\0440\0430\0445', 'The day in numbers'), body, 'https://etude.ristar.co/crm/#/reports');
  else
    return false;
  end if;
  return true;
end $$;

-- "Send me a test": to the caller's own devices, through the same app as the rest.
create function public.push_test() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  perform public.push_send(public.staff_app(), jsonb_build_object('include_aliases', jsonb_build_object('external_id', jsonb_build_array(me))),
    public.t3(U&'\05D4\05D5\05D3\05E2\05EA \05D1\05D3\05D9\05E7\05D4', U&'\041F\0440\043E\0432\0435\0440\043A\0430 \0443\0432\0435\0434\043E\043C\043B\0435\043D\0438\0439', 'Test notification'), public.t3(U&'\05D4\05D4\05EA\05E8\05D0\05D5\05EA \05E2\05D5\05D1\05D3\05D5\05EA \05D1\05DE\05DB\05E9\05D9\05E8 \05D4\05D6\05D4.', U&'\041D\0430 \044D\0442\043E\043C \0443\0441\0442\0440\043E\0439\0441\0442\0432\0435 \0443\0432\0435\0434\043E\043C\043B\0435\043D\0438\044F \0440\0430\0431\043E\0442\0430\044E\0442.', 'Notifications work on this device.'), 'https://etude.ristar.co/crm/#/notify', array[me], 'test');
end $$;

revoke all on function public.push_http(text, jsonb), public.push_check(), public.staff_app(), public.shekels(numeric),
  public.push_staff(text, jsonb, jsonb, text), public.payment_staff_push(), public.form_contact_push(),
  public.staff_digest(text), public.push_test()
from public, anon, authenticated;
grant execute on function public.push_test() to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- UTC; staff_digest keeps only 9:00 and 21:00 in Israel, summer and winter.
    perform cron.schedule('etude-staff-digest', '0 6,7,18,19 * * *', 'select public.staff_digest()');
    perform cron.schedule('etude-push-check', '*/5 * * * *', 'select public.push_check()');
  end if;
end $$;
