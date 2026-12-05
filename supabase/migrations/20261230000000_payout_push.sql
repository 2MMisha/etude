-- A payout tells the trainer (owner, 2026-12-05): when it is recorded, a push goes to
-- the trainers' app (its own OneSignal app, not the students') on the phones that
-- turned notifications on from that trainer's page (OneSignal tag "page" = the page
-- slug, as scripts/notify-trainers.mjs does): the amount, the period and the comment,
-- in Hebrew, Russian and English (OneSignal picks the phone's language).
-- Needs the trainers' app REST key in Vault as 'onesignal_trainers_rest_key';
-- without it nothing is sent and push_log says so. ASCII only.

create function public.payout_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t_name text;
  slug text;
  amt text := case when new.amount = trunc(new.amount) then trunc(new.amount)::text else new.amount::text end || ' ' || U&'\20AA';
  period text := '';
  note text := btrim(coalesce(new.comment, ''));
  rest_key text;
  sent boolean := false;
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
  begin
    if slug = '' then
      why := 'trainer has no name';
    elsif to_regclass('vault.decrypted_secrets') is not null
       and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname = 'http_post') then
      execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into rest_key using 'onesignal_trainers_rest_key';
      if rest_key is null then
        why := 'no onesignal_trainers_rest_key in vault';
      else
        execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        using 'https://api.onesignal.com/notifications?c=push',
          jsonb_build_object(
            'app_id', '4fba65f7-ea3b-4ab1-800a-6a2e2348d176',
            'target_channel', 'push',
            'filters', jsonb_build_array(jsonb_build_object('field', 'tag', 'key', 'page', 'relation', '=', 'value', slug)),
            'headings', head,
            'contents', body,
            'url', 'https://etude.ristar.co/trainers/me/'),
          jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Key ' || rest_key);
        sent := true;
      end if;
    else
      why := 'no pg_net or vault';
    end if;
  exception when others then
    why := sqlerrm;
  end;
  -- push_log keeps every attempt (staff can read it); the trainer's login, if any, as the address.
  insert into public.push_log (user_ids, lang, title, body, sent, note)
  values (coalesce((select array[user_id] from public.trainers where id = new.trainer_id and user_id is not null), '{}'),
          'ru', head ->> 'ru', body ->> 'ru', sent, concat_ws(' ', 'trainer page ' || slug, nullif(why, '')));
  return new;
end $$;
revoke all on function public.payout_push() from public, anon, authenticated;

create trigger payout_push after insert on public.trainer_payouts
  for each row execute function public.payout_push();
