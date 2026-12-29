-- Staff notifications go only through the CRM's own OneSignal app. The trainers' app and its key
-- are for trainers only (owner, 2026-12-29), so the fallback to them is gone: without the CRM's
-- key nothing is sent and push_log says so. ASCII only.

create or replace function public.push_staff(kind text, head jsonb, body jsonb, url text default 'https://etude.ristar.co/crm/') returns void
language plpgsql security definer set search_path = '' as $$
declare users uuid[];
begin
  users := array(select p.id from public.profiles p
                 where p.active and p.roles && array['owner', 'admin']::public.app_role[] and p.id is distinct from (select auth.uid())
                   and not kind = any (p.push_off));
  if coalesce(array_length(users, 1), 0) = 0 then return; end if;
  perform public.push_send('crm', jsonb_build_object('include_aliases', jsonb_build_object('external_id', to_jsonb(users))),
    head, body, url, users, 'staff');
exception when others then
  raise warning 'push_staff: %', sqlerrm; -- a notification never undoes the change that caused it
end $$;

create or replace function public.push_test() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  perform public.push_send('crm', jsonb_build_object('include_aliases', jsonb_build_object('external_id', jsonb_build_array(me))),
    public.t3(U&'\05D4\05D5\05D3\05E2\05EA \05D1\05D3\05D9\05E7\05D4', U&'\041F\0440\043E\0432\0435\0440\043A\0430 \0443\0432\0435\0434\043E\043C\043B\0435\043D\0438\0439', 'Test notification'), public.t3(U&'\05D4\05D4\05EA\05E8\05D0\05D5\05EA \05E2\05D5\05D1\05D3\05D5\05EA \05D1\05DE\05DB\05E9\05D9\05E8 \05D4\05D6\05D4.', U&'\041D\0430 \044D\0442\043E\043C \0443\0441\0442\0440\043E\0439\0441\0442\0432\0435 \0443\0432\0435\0434\043E\043C\043B\0435\043D\0438\044F \0440\0430\0431\043E\0442\0430\044E\0442.', 'Notifications work on this device.'), 'https://etude.ristar.co/crm/#/notify', array[me], 'test');
end $$;

drop function public.staff_app();
