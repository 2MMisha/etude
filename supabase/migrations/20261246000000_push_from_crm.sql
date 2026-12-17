-- Every notification from the CRM (owner, 2026-12-17): what notify.mjs and notify-trainers.mjs
-- sent from GitHub moves into the database, plus new ones. The CRM's staff get theirs through
-- the trainers' OneSignal app (the owner cannot make a third app): the CRM page subscribes
-- with the trainers' worker and logs in with the staff user's id (external_id).
--   push_send(app, target, head, body, url)  the one call to OneSignal for both apps; push_log keeps it
--   push_trainer(tid, ...)   a trainer's phones (tag "page" = the page slug); never the trainer who acted
--   push_staff(...)          owners and admins, by login (external_id); never the one who acted
-- Trainers hear at once: a private lesson added / changed / cancelled / given to another trainer,
-- the answer to a request, a group class changed for a date or every week.
-- Families hear: let in, payment received, documents to fill or update (weekly), a private lesson
-- reminder before it starts (the trainer too; setting lesson_reminder_minutes, 0 = off).
-- Everyone: the holiday greeting on its eve (holiday_days, made from src/lib/holidays.ts up to 2031).
-- Staff hear: a family waiting, a trainer's request or new lesson, an online sign-up.
-- staff_broadcast(audience, ref, msg, url): a message from the CRM to everyone, families,
-- a group, a programme, all trainers or one trainer. ASCII only.

insert into public.settings (id, value) values ('lesson_reminder_minutes', '120') on conflict (id) do nothing;

create function public.t3(he text, ru text, en text) returns jsonb
language sql immutable set search_path = '' as $$ select jsonb_build_object('he', he, 'ru', ru, 'en', en); $$;

create function public.push_send(app text, target jsonb, head jsonb, body jsonb, url text, log_users uuid[] default '{}', log_note text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  app_id text := case app when 'students' then '064969bd-2602-4775-b49a-7b60231111d5' when 'trainers' then '4fba65f7-ea3b-4ab1-800a-6a2e2348d176' end;
  key_name text := case app when 'students' then 'onesignal_rest_key' when 'trainers' then 'onesignal_trainers_rest_key' end;
  rest_key text;
  sent boolean := false;
  why text := '';
begin
  if app_id is null then raise exception 'unknown app %', app; end if;
  begin
    if to_regclass('vault.decrypted_secrets') is not null
       and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname = 'http_post') then
      execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into rest_key using key_name;
      if rest_key is null then
        why := 'no ' || key_name || ' in vault';
      else
        execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        using 'https://api.onesignal.com/notifications?c=push',
          jsonb_build_object('app_id', app_id, 'target_channel', 'push', 'headings', head, 'contents', body, 'url', url) || target,
          jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Key ' || rest_key);
        sent := true;
      end if;
    else
      why := 'no pg_net or vault';
    end if;
  exception when others then
    why := sqlerrm;
  end;
  insert into public.push_log (user_ids, lang, title, body, sent, note)
  values (coalesce(log_users, '{}'), 'ru', coalesce(head ->> 'ru', head ->> 'en', ''), coalesce(body ->> 'ru', body ->> 'en', ''), sent,
          concat_ws(' ', app || ': ' || log_note, nullif(why, '')));
end $$;

-- the same slug as payout_push and slugify() for plain names
create function public.trainer_slug(tid uuid) returns text
language sql stable set search_path = '' as $$
  select btrim(regexp_replace(lower(coalesce(full_name, '')), '[^[:alnum:]]+', '-', 'g'), '-') from public.trainers where id = tid;
$$;

create function public.push_trainer(tid uuid, head jsonb, body jsonb, url text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.trainers;
  slug text;
begin
  select * into t from public.trainers where id = tid;
  if t.id is null or t.archived then return; end if;
  if t.user_id is not null and t.user_id = (select auth.uid()) then return; end if; -- their own doing
  slug := public.trainer_slug(tid);
  if coalesce(slug, '') = '' then return; end if;
  perform public.push_send('trainers',
    jsonb_build_object('filters', jsonb_build_array(jsonb_build_object('field', 'tag', 'key', 'page', 'relation', '=', 'value', slug))),
    head, body, coalesce(url, 'https://etude.ristar.co/trainers/' || slug || '/'),
    case when t.user_id is null then '{}'::uuid[] else array[t.user_id] end, 'trainer page ' || slug);
end $$;

create function public.push_staff(head jsonb, body jsonb, url text default 'https://etude.ristar.co/crm/') returns void
language plpgsql security definer set search_path = '' as $$
declare users uuid[];
begin
  users := array(select p.id from public.profiles p
                 where p.active and p.roles && array['owner', 'admin']::public.app_role[] and p.id is distinct from (select auth.uid()));
  if coalesce(array_length(users, 1), 0) = 0 then return; end if;
  perform public.push_send('trainers', jsonb_build_object('include_aliases', jsonb_build_object('external_id', to_jsonb(users))),
    head, body, url, users, 'staff');
end $$;

-- Names of a lesson's people in a language (Hebrew name on Hebrew, English if filled on the others), and its guest.
create function public.lesson_who(lid uuid, lang text) returns text
language sql stable set search_path = '' as $$
  select nullif(concat_ws(', ',
    (select string_agg(case when lang = 'he' then s.full_name else coalesce(nullif(s.full_name_en, ''), s.full_name) end, ', ' order by ls.id)
       from public.lesson_students ls join public.students s on s.id = ls.student_id where ls.lesson_id = lid),
    (select nullif(l.guest_name, '') from public.lessons l where l.id = lid)), '');
$$;

-- "when, people, hall" in three languages
create function public.lesson_line(l public.lessons, prefix text default '') returns jsonb
language sql stable set search_path = '' as $$
  select public.t3(
    concat_ws(', ', prefix || public.when_text(l.held_on, l.start_time), public.lesson_who(l.id, 'he'), nullif(l.hall, '')),
    concat_ws(', ', prefix || public.when_text(l.held_on, l.start_time), public.lesson_who(l.id, 'ru'), nullif(l.hall, '')),
    concat_ws(', ', prefix || public.when_text(l.held_on, l.start_time), public.lesson_who(l.id, 'en'), nullif(l.hall, '')));
$$;

-- ---------- Trainers: their private lessons ----------

-- A new lesson, at the end of the transaction (its students are in by then).
create function public.lesson_new_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  l public.lessons;
  coach text;
begin
  select * into l from public.lessons where id = new.id;
  if l.id is null or not public.is_ahead(l.held_on) or l.status not in ('planned', 'requested') then return null; end if;
  if l.trainer_id is not distinct from public.my_trainer_id() then
    select full_name into coach from public.trainers where id = l.trainer_id;
    perform public.push_staff(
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
create constraint trigger lesson_new_push after insert on public.lessons
  deferrable initially deferred for each row execute function public.lesson_new_push();

create function public.lesson_trainer_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  gone jsonb := public.t3(U&'\05D4\05E9\05D9\05E2\05D5\05E8 \05D4\05E4\05E8\05D8\05D9 \05D1\05D5\05D8\05DC', U&'\0427\0430\0441\0442\043D\044B\0439 \0443\0440\043E\043A \043E\0442\043C\0435\043D\0451\043D', 'Private lesson cancelled');
begin
  if tg_op = 'DELETE' then
    if old.status in ('planned', 'requested') and public.is_ahead(old.held_on) then
      perform public.push_trainer(old.trainer_id,
        case when old.status = 'requested' then public.t3(U&'\05D4\05D1\05E7\05E9\05D4 \05DC\05E9\05D9\05E2\05D5\05E8 \05DC\05D0 \05D0\05D5\05E9\05E8\05D4', U&'\0423\0440\043E\043A \043D\0435 \043F\043E\0434\0442\0432\0435\0440\0436\0434\0451\043D', 'Lesson request declined') else gone end,
        public.lesson_line(old));
    end if;
    return old;
  end if;
  if not (public.is_ahead(new.held_on) or public.is_ahead(old.held_on)) then return new; end if;
  if old.status = 'requested' and new.status = 'planned' then
    perform public.push_trainer(new.trainer_id, public.t3(U&'\05D4\05E9\05D9\05E2\05D5\05E8 \05D0\05D5\05E9\05E8', U&'\0423\0440\043E\043A \043F\043E\0434\0442\0432\0435\0440\0436\0434\0451\043D', 'Lesson approved'), public.lesson_line(new));
  elsif old.status = 'planned' and new.status in ('cancelled', 'late_cancel') then
    if not exists (select 1 from public.lesson_requests q where q.lesson_id = new.id and q.status = 'pending' and q.kind = 'cancel') then
      perform public.push_trainer(new.trainer_id, gone, public.lesson_line(new));
    end if;
  elsif new.status = 'planned' and new.trainer_id is distinct from old.trainer_id then
    perform public.push_trainer(old.trainer_id, gone, public.lesson_line(old));
    perform public.push_trainer(new.trainer_id, public.t3(U&'\05E9\05D9\05E2\05D5\05E8 \05E4\05E8\05D8\05D9 \05D7\05D3\05E9', U&'\041D\043E\0432\044B\0439 \0447\0430\0441\0442\043D\044B\0439 \0443\0440\043E\043A', 'New private lesson'), public.lesson_line(new));
  elsif new.status = 'planned' and (new.held_on, new.start_time, new.hall, new.minutes) is distinct from (old.held_on, old.start_time, old.hall, old.minutes) then
    if not exists (select 1 from public.lesson_requests q where q.lesson_id = new.id and q.status = 'pending' and q.kind = 'move'
                   and q.new_date = new.held_on and q.new_time = new.start_time) then
      perform public.push_trainer(new.trainer_id, public.t3(U&'\05E9\05D9\05E0\05D5\05D9 \05D1\05E9\05D9\05E2\05D5\05E8 \05E4\05E8\05D8\05D9', U&'\0418\0437\043C\0435\043D\0435\043D\0438\0435 \0432 \0447\0430\0441\0442\043D\043E\043C \0443\0440\043E\043A\0435', 'Private lesson changed'),
        public.lesson_line(new, public.when_text(old.held_on, old.start_time) || ' > '));
    end if;
  end if;
  return new;
end $$;
create trigger lesson_trainer_push before delete on public.lessons for each row execute function public.lesson_trainer_push();
create trigger lesson_trainer_push_update after update on public.lessons for each row execute function public.lesson_trainer_push();

-- A trainer's request: staff hear when it arrives, the trainer when it is answered.
create function public.lesson_request_push() returns trigger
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
    perform public.push_staff(public.t3(U&'\05D1\05E7\05E9\05D4 \05DE\05DE\05D0\05DE\05DF', U&'\0417\0430\043F\0440\043E\0441 \0442\0440\0435\043D\0435\0440\0430', 'Trainer request'),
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
create trigger lesson_request_push after insert or update on public.lesson_requests for each row execute function public.lesson_request_push();

-- ---------- Trainers: group classes ----------

create function public.weekday_name(d int, lang text) returns text
language sql immutable set search_path = '' as $$
  select (case lang
    when 'he' then array[U&'\05E8\05D0\05E9\05D5\05DF', U&'\05E9\05E0\05D9', U&'\05E9\05DC\05D9\05E9\05D9', U&'\05E8\05D1\05D9\05E2\05D9', U&'\05D7\05DE\05D9\05E9\05D9', U&'\05E9\05D9\05E9\05D9', U&'\05E9\05D1\05EA']
    when 'ru' then array[U&'\0432\043E\0441\043A\0440\0435\0441\0435\043D\044C\0435', U&'\043F\043E\043D\0435\0434\0435\043B\044C\043D\0438\043A', U&'\0432\0442\043E\0440\043D\0438\043A', U&'\0441\0440\0435\0434\0430', U&'\0447\0435\0442\0432\0435\0440\0433', U&'\043F\044F\0442\043D\0438\0446\0430', U&'\0441\0443\0431\0431\043E\0442\0430']
    else array['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] end)[d + 1];
$$;

-- One date of a class changed: the slot's trainer and whoever replaces them.
create function public.slot_change_trainer_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.group_slot_changes := coalesce(new, old);
  s public.group_slots;
  grp text;
  coach text;
  state jsonb;
  head jsonb := public.t3(U&'\05E9\05D9\05E0\05D5\05D9 \05D1\05E9\05D9\05E2\05D5\05E8 \05E7\05D1\05D5\05E6\05EA\05D9', U&'\0418\0437\043C\0435\043D\0435\043D\0438\0435 \0432 \0433\0440\0443\043F\043F\043E\0432\043E\043C \0437\0430\043D\044F\0442\0438\0438', 'Group class changed');
  was text;
  tid uuid;
begin
  if not public.is_ahead(r.on_date) then return null; end if;
  if tg_op = 'UPDATE' and (new.cancelled, new.new_date, new.start_time, new.hall, new.trainer_id) is not distinct from (old.cancelled, old.new_date, old.start_time, old.hall, old.trainer_id) then
    return null;
  end if;
  select * into s from public.group_slots where id = r.slot_id;
  if s.id is null then return null; end if;
  select name into grp from public.groups where id = s.group_id;
  was := grp || ', ' || public.when_text(r.on_date, s.start_time) || ' > ';
  if tg_op = 'DELETE' then
    state := public.t3(was || U&'\05DB\05E8\05D2\05D9\05DC', was || U&'\043A\0430\043A \043E\0431\044B\0447\043D\043E', was || 'as usual');
  elsif new.cancelled then
    state := public.t3(was || U&'\05D1\05D5\05D8\05DC', was || U&'\043E\0442\043C\0435\043D\0435\043D\043E', was || 'cancelled');
  else
    select full_name into coach from public.trainers where id = coalesce(new.trainer_id, s.trainer_id);
    was := was || concat_ws(', ', public.when_text(coalesce(new.new_date, new.on_date), coalesce(new.start_time, s.start_time)), nullif(coalesce(nullif(new.hall, ''), s.hall), ''), coach);
    state := public.t3(was, was, was);
  end if;
  for tid in select distinct x from unnest(array[s.trainer_id, old.trainer_id, new.trainer_id]) x where x is not null loop
    perform public.push_trainer(tid, head, state);
  end loop;
  return null;
end $$;
create trigger slot_change_trainer_push after insert or update or delete on public.group_slot_changes
  for each row execute function public.slot_change_trainer_push();

-- The weekly schedule changed.
create function public.slot_trainer_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.group_slots := coalesce(new, old);
  grp text;
  line jsonb;
  head jsonb;
  tid uuid;
begin
  if tg_op = 'UPDATE' and (new.weekday, new.start_time, new.minutes, new.hall, new.trainer_id, new.group_id)
     is not distinct from (old.weekday, old.start_time, old.minutes, old.hall, old.trainer_id, old.group_id) then
    return null;
  end if;
  select name into grp from public.groups where id = r.group_id;
  line := public.t3(
    concat_ws(', ', grp || ': ' || public.weekday_name(r.weekday, 'he') || ' ' || to_char(r.start_time, 'HH24:MI'), nullif(r.hall, '')),
    concat_ws(', ', grp || ': ' || public.weekday_name(r.weekday, 'ru') || ' ' || to_char(r.start_time, 'HH24:MI'), nullif(r.hall, '')),
    concat_ws(', ', grp || ': ' || public.weekday_name(r.weekday, 'en') || ' ' || to_char(r.start_time, 'HH24:MI'), nullif(r.hall, '')));
  head := case when tg_op = 'DELETE' then public.t3(U&'\05E9\05D9\05E2\05D5\05E8 \05D4\05D5\05E1\05E8 \05DE\05D4\05DC\05D5\05D7', U&'\0417\0430\043D\044F\0442\0438\0435 \0443\0431\0440\0430\043D\043E \0438\0437 \0440\0430\0441\043F\0438\0441\0430\043D\0438\044F', 'Class removed from the schedule')
               else public.t3(U&'\05E9\05D9\05E0\05D5\05D9 \05D1\05DC\05D5\05D7 \05D4\05E9\05D1\05D5\05E2\05D9', U&'\0418\0437\043C\0435\043D\0435\043D\0438\0435 \0432 \043D\0435\0434\0435\043B\044C\043D\043E\043C \0440\0430\0441\043F\0438\0441\0430\043D\0438\0438', 'Weekly schedule changed') end;
  for tid in select distinct x from unnest(array[old.trainer_id, new.trainer_id]) x where x is not null loop
    perform public.push_trainer(tid, head, line);
  end loop;
  return null;
end $$;
create trigger slot_trainer_push after insert or update or delete on public.group_slots
  for each row execute function public.slot_trainer_push();

-- ---------- Reminder before a private lesson: trainer and students ----------

create table public.lesson_reminded (
  lesson_id uuid primary key references public.lessons (id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.lesson_reminded enable row level security;
revoke all on public.lesson_reminded from anon, authenticated;

create function public.lesson_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare
  mins int := coalesce((select (value #>> '{}')::int from public.settings where id = 'lesson_reminder_minutes'), 120);
  today date := (now() at time zone 'Asia/Jerusalem')::date;
  l public.lessons;
  coach text;
  kids uuid[];
  hm text;
  n int := 0;
begin
  if mins <= 0 then return 0; end if;
  for l in
    select x.* from public.lessons x
    where x.status = 'planned'
      and (x.held_on + x.start_time) at time zone 'Asia/Jerusalem' between now() + make_interval(mins => greatest(mins - 30, 0)) and now() + make_interval(mins => mins)
      and not exists (select 1 from public.lesson_reminded r where r.lesson_id = x.id)
  loop
    insert into public.lesson_reminded (lesson_id) values (l.id);
    select full_name into coach from public.trainers where id = l.trainer_id;
    hm := case when l.held_on = today then '' else to_char(l.held_on, 'DD.MM') || ' ' end || to_char(l.start_time, 'HH24:MI');
    perform public.push_trainer(l.trainer_id, public.t3(U&'\05EA\05D6\05DB\05D5\05E8\05EA: \05E9\05D9\05E2\05D5\05E8 \05E4\05E8\05D8\05D9', U&'\041D\0430\043F\043E\043C\0438\043D\0430\043D\0438\0435: \0447\0430\0441\0442\043D\044B\0439 \0443\0440\043E\043A', 'Reminder: private lesson'),
      public.lesson_line(l));
    select array_agg(student_id) into kids from public.lesson_students where lesson_id = l.id;
    if kids is not null then
      perform public.push_students(kids, jsonb_build_object(
        'he', jsonb_build_array(U&'\05EA\05D6\05DB\05D5\05E8\05EA: \05E9\05D9\05E2\05D5\05E8 \05E4\05E8\05D8\05D9', case when l.held_on = today then U&'\05D4\05D9\05D5\05DD \05D1-' else '' end || hm || concat(U&' \05E2\05DD ' || coach)),
        'ru', jsonb_build_array(U&'\041D\0430\043F\043E\043C\0438\043D\0430\043D\0438\0435: \0447\0430\0441\0442\043D\044B\0439 \0443\0440\043E\043A', case when l.held_on = today then U&'\0421\0435\0433\043E\0434\043D\044F \0432 ' else '' end || hm || concat(U&', \0442\0440\0435\043D\0435\0440 ' || coach)),
        'en', jsonb_build_array('Reminder: private lesson', case when l.held_on = today then 'Today at ' else '' end || hm || concat(' with ' || coach))),
        'https://etude.ristar.co/student/#schedule');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- Families ----------

-- Let in (or a login joined to a family already let in).
create function public.family_welcome_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lg text := case when new.lang in ('he', 'ru', 'en') then new.lang else 'he' end;
begin
  if new.user_id is not null and new.approved and not new.archived
     and (not old.approved or old.user_id is null) then
    perform public.push_users(array[new.user_id], lg,
      (public.t3(U&'\05D1\05E8\05D5\05DB\05D9\05DD \05D4\05D1\05D0\05D9\05DD \05DC-ETUDE!', U&'\0414\043E\0431\0440\043E \043F\043E\0436\0430\043B\043E\0432\0430\0442\044C \0432 ETUDE!', 'Welcome to ETUDE!')) ->> lg,
      (public.t3(U&'\05D4\05D7\05E9\05D1\05D5\05DF \05D0\05D5\05E9\05E8. \05D0\05E4\05E9\05E8 \05DC\05D4\05D5\05E1\05D9\05E3 \05EA\05DC\05DE\05D9\05D3\05D9\05DD \05D5\05DC\05DE\05DC\05D0 \05DE\05E1\05DE\05DB\05D9\05DD.', U&'\0410\043A\043A\0430\0443\043D\0442 \043F\043E\0434\0442\0432\0435\0440\0436\0434\0451\043D. \0422\0435\043F\0435\0440\044C \043C\043E\0436\043D\043E \0434\043E\0431\0430\0432\0438\0442\044C \0443\0447\0435\043D\0438\043A\043E\0432 \0438 \0437\0430\043F\043E\043B\043D\0438\0442\044C \0434\043E\043A\0443\043C\0435\043D\0442\044B.', 'Your account is approved. You can now add students and fill in the documents.')) ->> lg,
      'https://etude.ristar.co/student/family/');
  end if;
  return null;
end $$;
create trigger family_welcome_push after update on public.clients for each row execute function public.family_welcome_push();

-- A new family registered online: staff hear.
create function public.family_waiting_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.online and not new.approved then
    perform public.push_staff(public.t3(U&'\05DE\05E9\05E4\05D7\05D4 \05D7\05D3\05E9\05D4 \05DE\05DE\05EA\05D9\05E0\05D4', U&'\041D\043E\0432\0430\044F \0441\0435\043C\044C\044F \0436\0434\0451\0442 \043F\043E\0434\0442\0432\0435\0440\0436\0434\0435\043D\0438\044F', 'New family waiting'),
      public.t3(new.full_name, new.full_name, new.full_name), 'https://etude.ristar.co/crm/#/client/' || new.id || '/reg');
  end if;
  return null;
end $$;
create trigger family_waiting_push after insert on public.clients for each row execute function public.family_waiting_push();

-- A payment recorded: the account holder hears, with a link to its confirmation.
create function public.payment_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c public.clients;
  lg text;
  amt text := rtrim(rtrim(to_char(new.amount, 'FM999999990.00'), '0'), '.') || U&' \20AA';
begin
  if new.client_id is null or new.amount <= 0 or new.voided then return null; end if;
  select * into c from public.clients where id = new.client_id;
  if c.user_id is null or not c.approved or c.archived then return null; end if;
  lg := case when c.lang in ('he', 'ru', 'en') then c.lang else 'he' end;
  perform public.push_users(array[c.user_id], lg,
    (public.t3(U&'\05D4\05EA\05E9\05DC\05D5\05DD \05D4\05EA\05E7\05D1\05DC', U&'\041E\043F\043B\0430\0442\0430 \043F\043E\043B\0443\0447\0435\043D\0430', 'Payment received')) ->> lg,
    (public.t3(amt || U&', \05D0\05D9\05E9\05D5\05E8 \05DE\05E1'' ' || new.number, amt || U&', \043F\043E\0434\0442\0432\0435\0440\0436\0434\0435\043D\0438\0435 \2116 ' || new.number, amt || ', confirmation No. ' || new.number)) ->> lg,
    'https://etude.ristar.co/student/family/#/receipt/' || new.id);
  return null;
end $$;
create trigger payment_push after insert on public.payments for each row execute function public.payment_push();

-- A form counts until 31 August of its school year (validUntil() in src/crm/forms.ts).
create function public.form_valid_until(at timestamptz) returns date
language sql immutable set search_path = '' as $$
  select make_date(extract(year from (at at time zone 'Asia/Jerusalem'))::int
                   + case when extract(month from (at at time zone 'Asia/Jerusalem')) >= 8 then 1 else 0 end, 8, 31);
$$;

-- Weekly: families whose students have a form missing, marked to update, or ending within 30 days.
create function public.docs_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare
  soon date := (now() at time zone 'Asia/Jerusalem')::date + 30;
  r record;
  lg text;
  n int := 0;
begin
  for r in
    select c.id, c.user_id, c.lang,
      string_agg(split_part(s.full_name, ' ', 1), ', ' order by s.full_name) as he,
      string_agg(split_part(coalesce(nullif(s.full_name_en, ''), s.full_name), ' ', 1), ', ' order by s.full_name) as en
    from public.clients c join public.students s on s.client_id = c.id
    where c.user_id is not null and c.approved and not c.archived and not s.archived
      and exists (
        select 1 from unnest(public.forms_needed(s)) f
        where not exists (
          select 1 from (select sf.submitted_at, sf.needs_update from public.student_forms sf
                         where sf.student_id = s.id and sf.form = f order by sf.submitted_at desc limit 1) last
          where not last.needs_update and public.form_valid_until(last.submitted_at) > soon))
    group by c.id, c.user_id, c.lang
  loop
    lg := case when r.lang in ('he', 'ru', 'en') then r.lang else 'he' end;
    perform public.push_users(array[r.user_id], lg,
      (public.t3(U&'\05DE\05E1\05DE\05DB\05D9\05DD \05DC\05DE\05D9\05DC\05D5\05D9', U&'\0414\043E\043A\0443\043C\0435\043D\0442\044B \0434\043B\044F \0437\0430\043F\043E\043B\043D\0435\043D\0438\044F', 'Documents to fill in')) ->> lg,
      (public.t3(r.he || U&': \05E0\05D0 \05DC\05DE\05DC\05D0 \05D0\05D5 \05DC\05E2\05D3\05DB\05DF \05D1\05D0\05E4\05DC\05D9\05E7\05E6\05D9\05D4 \2190 "\05D4\05D7\05E9\05D1\05D5\05DF".', r.en || U&': \043F\043E\0436\0430\043B\0443\0439\0441\0442\0430, \0437\0430\043F\043E\043B\043D\0438\0442\0435 \0438\043B\0438 \043E\0431\043D\043E\0432\0438\0442\0435 \0432 \043F\0440\0438\043B\043E\0436\0435\043D\0438\0438 \2192 \00AB\041A\0430\0431\0438\043D\0435\0442\00BB.', r.en || U&': please fill in or update them in the app \2192 Account.')) ->> lg,
      'https://etude.ristar.co/student/family/');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- Staff: online sign-ups ----------

create function public.entry_staff_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  who text;
  line text;
begin
  if public.is_staff() or new.partner_of is not null then return null; end if;
  select * into e from public.events where id = new.event_id;
  select coalesce(nullif(new.guest_name, ''), (select full_name from public.students where id = new.student_id), '') into who;
  line := concat_ws(': ', coalesce(e.title, public.when_text(new.held_on, null)), who);
  perform public.push_staff(
    case when new.waiting then public.t3(U&'\05D4\05E8\05E9\05DE\05D4 \05DC\05E8\05E9\05D9\05DE\05EA \05D4\05DE\05EA\05E0\05D4', U&'\0417\0430\043F\0438\0441\044C \0432 \043B\0438\0441\0442 \043E\0436\0438\0434\0430\043D\0438\044F', 'Waiting list sign-up')
         else public.t3(U&'\05D4\05E8\05E9\05DE\05D4 \05D7\05D3\05E9\05D4', U&'\041D\043E\0432\0430\044F \0437\0430\043F\0438\0441\044C', 'New sign-up') end,
    public.t3(line, line, line), 'https://etude.ristar.co/crm/#/lessons/' || new.held_on);
  return null;
end $$;
create trigger entry_staff_push after insert on public.entries for each row execute function public.entry_staff_push();

-- ---------- Holidays ----------

create table public.holiday_texts (id text primary key, name jsonb not null, wish jsonb not null);
create table public.holiday_days (on_date date not null, holiday_id text not null references public.holiday_texts (id), primary key (on_date, holiday_id));
alter table public.holiday_texts enable row level security;
alter table public.holiday_days enable row level security;
revoke all on public.holiday_texts, public.holiday_days from anon, authenticated;

create function public.holiday_push() returns int
language plpgsql security definer set search_path = '' as $$
declare
  h public.holiday_texts;
  n int := 0;
begin
  for h in select t.* from public.holiday_days d join public.holiday_texts t on t.id = d.holiday_id
           where d.on_date = (now() at time zone 'Asia/Jerusalem')::date loop
    perform public.push_send('students', jsonb_build_object('included_segments', jsonb_build_array('Total Subscriptions')),
      h.name, h.wish, 'https://etude.ristar.co/student/', '{}', 'holiday ' || h.id);
    perform public.push_send('trainers', jsonb_build_object('filters', jsonb_build_array(jsonb_build_object('field', 'tag', 'key', 'page', 'relation', 'exists'))),
      h.name, h.wish, 'https://etude.ristar.co/trainers/', '{}', 'holiday ' || h.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- A message from the CRM ----------
-- audience: everyone (every phone with the students' app) | families | group | program | trainers | trainer
-- msg = {he: [title, text], ru: [...], en: [...]}; an empty language takes Hebrew, then Russian, then English.
-- Returns how many families or trainers it went to; -1 = every phone with the app (unknown number).
create function public.staff_broadcast(audience text, ref uuid, msg jsonb, url text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  fallback jsonb;
  m3 jsonb := '{}';
  lg text;
  sids uuid[];
  head jsonb;
  body jsonb;
  tid uuid;
  n int := 0;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  if url is not null and url not like 'https://etude.ristar.co/%' then raise exception 'the link must be on etude.ristar.co'; end if;
  select m into fallback from (
    select msg -> 'he' as m, 1 as o union all select msg -> 'ru', 2 union all select msg -> 'en', 3
  ) x where length(btrim(coalesce(m ->> 0, ''))) > 0 and length(btrim(coalesce(m ->> 1, ''))) > 0 order by o limit 1;
  if fallback is null then raise exception 'a title and a text are needed in at least one language'; end if;
  foreach lg in array array['he', 'ru', 'en'] loop
    m3 := m3 || jsonb_build_object(lg, case when length(btrim(coalesce(msg -> lg ->> 0, ''))) > 0 and length(btrim(coalesce(msg -> lg ->> 1, ''))) > 0
      then jsonb_build_array(btrim(msg -> lg ->> 0), btrim(msg -> lg ->> 1)) else jsonb_build_array(btrim(fallback ->> 0), btrim(fallback ->> 1)) end);
    if length(m3 -> lg ->> 0) > 100 or length(m3 -> lg ->> 1) > 1000 then raise exception 'the message is too long'; end if;
  end loop;
  head := public.t3(m3 -> 'he' ->> 0, m3 -> 'ru' ->> 0, m3 -> 'en' ->> 0);
  body := public.t3(m3 -> 'he' ->> 1, m3 -> 'ru' ->> 1, m3 -> 'en' ->> 1);

  if audience = 'everyone' then
    perform public.push_send('students', jsonb_build_object('included_segments', jsonb_build_array('Total Subscriptions')),
      head, body, coalesce(url, 'https://etude.ristar.co/student/'), '{}', 'everyone');
    return -1;
  elsif audience = 'trainers' then
    perform public.push_send('trainers', jsonb_build_object('filters', jsonb_build_array(jsonb_build_object('field', 'tag', 'key', 'page', 'relation', 'exists'))),
      head, body, coalesce(url, 'https://etude.ristar.co/trainers/'), '{}', 'all trainers');
    return -1;
  elsif audience = 'trainer' then
    select id into tid from public.trainers where id = ref and not archived;
    if tid is null then raise exception 'no such trainer'; end if;
    perform public.push_trainer(tid, head, body, url);
    return 1;
  elsif audience = 'families' then
    sids := array(select s.id from public.students s where not s.archived);
  elsif audience = 'group' then
    sids := array(select distinct e.student_id from public.enrollments e join public.students s on s.id = e.student_id
                  where not s.archived and public.in_group(e.group_id, ref));
  elsif audience = 'program' then
    sids := array(select distinct e.student_id from public.enrollments e join public.students s on s.id = e.student_id
                  join public.groups g on g.id = e.group_id where not s.archived and g.program_id = ref);
  else
    raise exception 'unknown audience';
  end if;
  perform public.push_students(sids, m3, coalesce(url, 'https://etude.ristar.co/student/'));
  select count(distinct c.id) into n from public.students s join public.clients c on c.id = s.client_id
  where s.id = any (sids) and c.user_id is not null and c.approved and not c.archived;
  return n;
end $$;

revoke all on function public.t3(text, text, text), public.push_send(text, jsonb, jsonb, jsonb, text, uuid[], text), public.trainer_slug(uuid),
  public.push_trainer(uuid, jsonb, jsonb, text), public.push_staff(jsonb, jsonb, text), public.lesson_who(uuid, text),
  public.lesson_line(public.lessons, text), public.lesson_new_push(), public.lesson_trainer_push(), public.lesson_request_push(),
  public.weekday_name(int, text), public.slot_change_trainer_push(), public.slot_trainer_push(), public.lesson_reminders(),
  public.family_welcome_push(), public.family_waiting_push(), public.payment_push(), public.form_valid_until(timestamptz),
  public.docs_reminders(), public.entry_staff_push(), public.holiday_push()
from public, anon, authenticated;
revoke all on function public.staff_broadcast(text, uuid, jsonb, text) from public, anon;
grant execute on function public.staff_broadcast(text, uuid, jsonb, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('etude-lesson-reminders', '*/10 * * * *', 'select public.lesson_reminders()');
    perform cron.schedule('etude-docs-reminders', '30 7 * * 0', 'select public.docs_reminders()');
    perform cron.schedule('etude-holidays', '0 7 * * *', 'select public.holiday_push()');
  end if;
end $$;

insert into public.holiday_texts (id, name, wish) values
  ('rosh-hashana', '{"he":"\u05e8\u05d0\u05e9 \u05d4\u05e9\u05e0\u05d4","ru":"\u0420\u043e\u0448 \u0445\u0430-\u0428\u0430\u043d\u0430","en":"Rosh Hashanah"}', '{"he":"\u05e9\u05e0\u05d4 \u05d8\u05d5\u05d1\u05d4 \u05d5\u05de\u05ea\u05d5\u05e7\u05d4!","ru":"\u0428\u0430\u043d\u0430 \u0442\u043e\u0432\u0430 \u0443-\u043c\u0435\u0442\u0443\u043a\u0430! \u0414\u043e\u0431\u0440\u043e\u0433\u043e \u0438 \u0441\u043b\u0430\u0434\u043a\u043e\u0433\u043e \u0433\u043e\u0434\u0430!","en":"Shana Tova! A good and sweet year!"}'),
  ('yom-kippur', '{"he":"\u05d9\u05d5\u05dd \u05db\u05d9\u05e4\u05d5\u05e8","ru":"\u0419\u043e\u043c \u041a\u0438\u043f\u0443\u0440","en":"Yom Kippur"}', '{"he":"\u05d2\u05de\u05e8 \u05d7\u05ea\u05d9\u05de\u05d4 \u05d8\u05d5\u05d1\u05d4!","ru":"\u0413\u043c\u0430\u0440 \u0445\u0430\u0442\u0438\u043c\u0430 \u0442\u043e\u0432\u0430!","en":"G''mar Chatima Tova!"}'),
  ('sukkot', '{"he":"\u05e1\u05d5\u05db\u05d5\u05ea","ru":"\u0421\u0443\u043a\u043a\u043e\u0442","en":"Sukkot"}', '{"he":"\u05d7\u05d2 \u05e1\u05d5\u05db\u05d5\u05ea \u05e9\u05de\u05d7!","ru":"\u0425\u0430\u0433 \u0421\u0443\u043a\u043a\u043e\u0442 \u0441\u0430\u043c\u0435\u0430\u0445!","en":"Happy Sukkot!"}'),
  ('simchat-torah', '{"he":"\u05e9\u05de\u05d7\u05ea \u05ea\u05d5\u05e8\u05d4","ru":"\u0421\u0438\u043c\u0445\u0430\u0442 \u0422\u043e\u0440\u0430","en":"Simchat Torah"}', '{"he":"\u05d7\u05d2 \u05e9\u05de\u05d7!","ru":"\u0412\u0435\u0441\u0451\u043b\u043e\u0439 \u0421\u0438\u043c\u0445\u0430\u0442 \u0422\u043e\u0440\u044b!","en":"Happy Simchat Torah!"}'),
  ('hanukkah', '{"he":"\u05d7\u05e0\u05d5\u05db\u05d4","ru":"\u0425\u0430\u043d\u0443\u043a\u0430","en":"Hanukkah"}', '{"he":"\u05d7\u05d2 \u05d7\u05e0\u05d5\u05db\u05d4 \u05e9\u05de\u05d7!","ru":"\u0425\u0430\u0433 \u0425\u0430\u043d\u0443\u043a\u0430 \u0441\u0430\u043c\u0435\u0430\u0445! \u0421\u0432\u0435\u0442\u043b\u043e\u0439 \u0425\u0430\u043d\u0443\u043a\u0438!","en":"Happy Hanukkah!"}'),
  ('new-year', '{"he":"\u05d4\u05e9\u05e0\u05d4 \u05d4\u05d7\u05d3\u05e9\u05d4","ru":"\u041d\u043e\u0432\u044b\u0439 \u0433\u043e\u0434","en":"New Year"}', '{"he":"\u05e9\u05e0\u05d4 \u05d0\u05d6\u05e8\u05d7\u05d9\u05ea \u05d8\u05d5\u05d1\u05d4!","ru":"\u0421 \u041d\u043e\u0432\u044b\u043c \u0433\u043e\u0434\u043e\u043c!","en":"Happy New Year!"}'),
  ('tu-bishvat', '{"he":"\u05d8\u05f4\u05d5 \u05d1\u05e9\u05d1\u05d8","ru":"\u0422\u0443 \u0431\u0438-\u0428\u0432\u0430\u0442","en":"Tu BiShvat"}', '{"he":"\u05d8\u05f4\u05d5 \u05d1\u05e9\u05d1\u05d8 \u05e9\u05de\u05d7!","ru":"\u0421 \u041d\u043e\u0432\u044b\u043c \u0433\u043e\u0434\u043e\u043c \u0434\u0435\u0440\u0435\u0432\u044c\u0435\u0432!","en":"Happy Tu BiShvat!"}'),
  ('womens-day', '{"he":"\u05d9\u05d5\u05dd \u05d4\u05d0\u05d9\u05e9\u05d4 \u05d4\u05d1\u05d9\u05e0\u05dc\u05d0\u05d5\u05de\u05d9","ru":"8 \u041c\u0430\u0440\u0442\u0430","en":"International Women''s Day"}', '{"he":"\u05d9\u05d5\u05dd \u05d0\u05d9\u05e9\u05d4 \u05e9\u05de\u05d7!","ru":"\u0421 8 \u041c\u0430\u0440\u0442\u0430!","en":"Happy Women''s Day!"}'),
  ('purim', '{"he":"\u05e4\u05d5\u05e8\u05d9\u05dd","ru":"\u041f\u0443\u0440\u0438\u043c","en":"Purim"}', '{"he":"\u05e4\u05d5\u05e8\u05d9\u05dd \u05e9\u05de\u05d7!","ru":"\u0412\u0435\u0441\u0451\u043b\u043e\u0433\u043e \u041f\u0443\u0440\u0438\u043c\u0430!","en":"Happy Purim!"}'),
  ('aliyah-day', '{"he":"\u05d9\u05d5\u05dd \u05d4\u05e2\u05dc\u05d9\u05d9\u05d4","ru":"\u0414\u0435\u043d\u044c \u0430\u043b\u0438\u0438","en":"Aliyah Day"}', '{"he":"\u05d9\u05d5\u05dd \u05e2\u05dc\u05d9\u05d9\u05d4 \u05e9\u05de\u05d7!","ru":"\u0421 \u0414\u043d\u0451\u043c \u0430\u043b\u0438\u0438!","en":"Happy Aliyah Day!"}'),
  ('pesach', '{"he":"\u05e4\u05e1\u05d7","ru":"\u041f\u0435\u0441\u0430\u0445","en":"Passover"}', '{"he":"\u05d7\u05d2 \u05e4\u05e1\u05d7 \u05e9\u05de\u05d7!","ru":"\u0425\u0430\u0433 \u041f\u0435\u0441\u0430\u0445 \u0441\u0430\u043c\u0435\u0430\u0445!","en":"Happy Passover!"}'),
  ('dance-day', '{"he":"\u05d9\u05d5\u05dd \u05d4\u05e8\u05d9\u05e7\u05d5\u05d3 \u05d4\u05d1\u05d9\u05e0\u05dc\u05d0\u05d5\u05de\u05d9","ru":"\u041c\u0435\u0436\u0434\u0443\u043d\u0430\u0440\u043e\u0434\u043d\u044b\u0439 \u0434\u0435\u043d\u044c \u0442\u0430\u043d\u0446\u0430","en":"International Dance Day"}', '{"he":"\u05d9\u05d5\u05dd \u05e8\u05d9\u05e7\u05d5\u05d3 \u05e9\u05de\u05d7!","ru":"\u0421 \u041c\u0435\u0436\u0434\u0443\u043d\u0430\u0440\u043e\u0434\u043d\u044b\u043c \u0434\u043d\u0451\u043c \u0442\u0430\u043d\u0446\u0430!","en":"Happy International Dance Day!"}'),
  ('yom-haatzmaut', '{"he":"\u05d9\u05d5\u05dd \u05d4\u05e2\u05e6\u05de\u05d0\u05d5\u05ea","ru":"\u0414\u0435\u043d\u044c \u043d\u0435\u0437\u0430\u0432\u0438\u0441\u0438\u043c\u043e\u0441\u0442\u0438","en":"Independence Day"}', '{"he":"\u05de\u05d6\u05dc \u05d8\u05d5\u05d1 \u05dc\u05de\u05d3\u05d9\u05e0\u05ea \u05d9\u05e9\u05e8\u05d0\u05dc!","ru":"\u0421 \u0414\u043d\u0451\u043c \u043d\u0435\u0437\u0430\u0432\u0438\u0441\u0438\u043c\u043e\u0441\u0442\u0438 \u0418\u0437\u0440\u0430\u0438\u043b\u044f!","en":"Happy Independence Day!"}'),
  ('victory-day', '{"he":"\u05d9\u05d5\u05dd \u05d4\u05e0\u05d9\u05e6\u05d7\u05d5\u05df","ru":"\u0414\u0435\u043d\u044c \u041f\u043e\u0431\u0435\u0434\u044b","en":"Victory Day"}', '{"he":"\u05d9\u05d5\u05dd \u05d4\u05e0\u05d9\u05e6\u05d7\u05d5\u05df \u05e2\u05dc \u05d2\u05e8\u05de\u05e0\u05d9\u05d4 \u05d4\u05e0\u05d0\u05e6\u05d9\u05ea","ru":"\u0421 \u0414\u043d\u0451\u043c \u041f\u043e\u0431\u0435\u0434\u044b!","en":"Victory Day"}'),
  ('lag-baomer', '{"he":"\u05dc\u05f4\u05d2 \u05d1\u05e2\u05d5\u05de\u05e8","ru":"\u041b\u0430\u0433 \u0431\u0430-\u041e\u043c\u0435\u0440","en":"Lag BaOmer"}', '{"he":"\u05dc\u05f4\u05d2 \u05d1\u05e2\u05d5\u05de\u05e8 \u05e9\u05de\u05d7!","ru":"\u0421 \u043f\u0440\u0430\u0437\u0434\u043d\u0438\u043a\u043e\u043c \u041b\u0430\u0433 \u0431\u0430-\u041e\u043c\u0435\u0440!","en":"Happy Lag BaOmer!"}'),
  ('shavuot', '{"he":"\u05e9\u05d1\u05d5\u05e2\u05d5\u05ea","ru":"\u0428\u0430\u0432\u0443\u043e\u0442","en":"Shavuot"}', '{"he":"\u05d7\u05d2 \u05e9\u05d1\u05d5\u05e2\u05d5\u05ea \u05e9\u05de\u05d7!","ru":"\u0425\u0430\u0433 \u0428\u0430\u0432\u0443\u043e\u0442 \u0441\u0430\u043c\u0435\u0430\u0445!","en":"Happy Shavuot!"}'),
  ('tu-beav', '{"he":"\u05d8\u05f4\u05d5 \u05d1\u05d0\u05d1","ru":"\u0422\u0443 \u0431\u0435-\u0410\u0432","en":"Tu B''Av"}', '{"he":"\u05d7\u05d2 \u05d0\u05d4\u05d1\u05d4 \u05e9\u05de\u05d7!","ru":"\u0421 \u043f\u0440\u0430\u0437\u0434\u043d\u0438\u043a\u043e\u043c \u043b\u044e\u0431\u0432\u0438!","en":"Happy Tu B''Av, the day of love!"}');

insert into public.holiday_days (on_date, holiday_id) values
  ('2026-12-31', 'new-year'),
  ('2027-01-23', 'tu-bishvat'),
  ('2027-03-08', 'womens-day'),
  ('2027-03-22', 'purim'),
  ('2027-04-17', 'aliyah-day'),
  ('2027-04-21', 'pesach'),
  ('2027-04-29', 'dance-day'),
  ('2027-05-09', 'victory-day'),
  ('2027-05-12', 'yom-haatzmaut'),
  ('2027-05-24', 'lag-baomer'),
  ('2027-06-10', 'shavuot'),
  ('2027-08-18', 'tu-beav'),
  ('2027-10-01', 'rosh-hashana'),
  ('2027-10-10', 'yom-kippur'),
  ('2027-10-15', 'sukkot'),
  ('2027-10-23', 'simchat-torah'),
  ('2027-12-24', 'hanukkah'),
  ('2027-12-31', 'new-year'),
  ('2028-02-12', 'tu-bishvat'),
  ('2028-03-08', 'womens-day'),
  ('2028-03-11', 'purim'),
  ('2028-04-06', 'aliyah-day'),
  ('2028-04-10', 'pesach'),
  ('2028-04-29', 'dance-day'),
  ('2028-05-02', 'yom-haatzmaut'),
  ('2028-05-09', 'victory-day'),
  ('2028-05-13', 'lag-baomer'),
  ('2028-05-30', 'shavuot'),
  ('2028-08-07', 'tu-beav'),
  ('2028-09-20', 'rosh-hashana'),
  ('2028-09-29', 'yom-kippur'),
  ('2028-10-04', 'sukkot'),
  ('2028-10-12', 'simchat-torah'),
  ('2028-12-12', 'hanukkah'),
  ('2028-12-31', 'new-year'),
  ('2029-01-31', 'tu-bishvat'),
  ('2029-02-28', 'purim'),
  ('2029-03-08', 'womens-day'),
  ('2029-03-26', 'aliyah-day'),
  ('2029-03-30', 'pesach'),
  ('2029-04-19', 'yom-haatzmaut'),
  ('2029-04-29', 'dance-day'),
  ('2029-05-02', 'lag-baomer'),
  ('2029-05-09', 'victory-day'),
  ('2029-05-19', 'shavuot'),
  ('2029-07-27', 'tu-beav'),
  ('2029-09-09', 'rosh-hashana'),
  ('2029-09-18', 'yom-kippur'),
  ('2029-09-23', 'sukkot'),
  ('2029-10-01', 'simchat-torah'),
  ('2029-12-01', 'hanukkah'),
  ('2029-12-31', 'new-year'),
  ('2030-01-19', 'tu-bishvat'),
  ('2030-03-08', 'womens-day'),
  ('2030-03-18', 'purim'),
  ('2030-04-13', 'aliyah-day'),
  ('2030-04-17', 'pesach'),
  ('2030-04-29', 'dance-day'),
  ('2030-05-08', 'yom-haatzmaut'),
  ('2030-05-09', 'victory-day'),
  ('2030-05-20', 'lag-baomer'),
  ('2030-06-06', 'shavuot'),
  ('2030-08-14', 'tu-beav'),
  ('2030-09-27', 'rosh-hashana'),
  ('2030-10-06', 'yom-kippur'),
  ('2030-10-11', 'sukkot'),
  ('2030-10-19', 'simchat-torah'),
  ('2030-12-20', 'hanukkah'),
  ('2030-12-31', 'new-year'),
  ('2031-02-08', 'tu-bishvat'),
  ('2031-03-08', 'womens-day'),
  ('2031-03-08', 'purim'),
  ('2031-04-03', 'aliyah-day'),
  ('2031-04-07', 'pesach'),
  ('2031-04-29', 'dance-day'),
  ('2031-04-29', 'yom-haatzmaut'),
  ('2031-05-09', 'victory-day'),
  ('2031-05-10', 'lag-baomer'),
  ('2031-05-27', 'shavuot'),
  ('2031-08-04', 'tu-beav'),
  ('2031-09-17', 'rosh-hashana'),
  ('2031-09-26', 'yom-kippur'),
  ('2031-10-01', 'sukkot'),
  ('2031-10-09', 'simchat-torah'),
  ('2031-12-09', 'hanukkah'),
  ('2031-12-31', 'new-year');
