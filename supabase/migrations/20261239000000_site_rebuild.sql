-- The site rebuilds itself soon after the timetable changes, instead of waiting
-- for GitHub's "hourly" run (which GitHub delays: in December 2026 it ran two or
-- three times a day). Any change to lessons, their students, group classes, their
-- one-date changes, master classes, rentals, groups or trainers marks the time;
-- every five minutes pg_cron looks: once ten minutes have passed with no new
-- change, it asks GitHub to run deploy.yml (workflow_dispatch), once per burst
-- of changes. The rebuild then redraws the calendar feeds, /data/timetable.json
-- and sends the trainers their "schedule changed" pushes, one per burst.
--
-- Needs a GitHub token in Vault (the owner makes it: fine-grained, only this
-- repository, Actions: read and write), pasted in the SQL editor once:
--   select vault.create_secret('<the token>', 'github_dispatch_token');
-- Without it nothing is sent and site_rebuild.note says why.
-- A one-row technical table: no log_change trigger (it would log every lesson twice).

create table public.site_rebuild (
  id int primary key default 1 check (id = 1),
  changed_at timestamptz,   -- the last change to anything on the timetable
  asked_at timestamptz,     -- the last time GitHub was asked to rebuild
  note text                 -- what happened then
);
insert into public.site_rebuild (id) values (1);
alter table public.site_rebuild enable row level security;
create policy site_rebuild_staff_read on public.site_rebuild for select to authenticated using ((select public.is_staff()));

create function public.site_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.site_rebuild set changed_at = now() where id = 1;
  return null;
end $$;
revoke all on function public.site_changed() from public, anon, authenticated;

create trigger site_changed after insert or update or delete on public.lessons for each statement execute function public.site_changed();
create trigger site_changed after insert or update or delete on public.lesson_students for each statement execute function public.site_changed();
create trigger site_changed after insert or update or delete on public.group_slots for each statement execute function public.site_changed();
create trigger site_changed after insert or update or delete on public.group_slot_changes for each statement execute function public.site_changed();
create trigger site_changed after insert or update or delete on public.events for each statement execute function public.site_changed();
create trigger site_changed after insert or update or delete on public.rentals for each statement execute function public.site_changed();
create trigger site_changed after insert or update or delete on public.groups for each statement execute function public.site_changed();
create trigger site_changed after insert or update or delete on public.trainers for each statement execute function public.site_changed();

-- quiet: how long nothing must change before the rebuild is asked for.
create function public.site_rebuild_check(quiet interval default interval '10 minutes') returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.site_rebuild;
  tok text;
  why text;
begin
  select * into r from public.site_rebuild where id = 1 for update;
  if r.changed_at is null or (r.asked_at is not null and r.asked_at >= r.changed_at) then return 'nothing new'; end if;
  if r.changed_at > now() - quiet then return 'waiting for quiet'; end if;
  begin
    if to_regclass('vault.decrypted_secrets') is not null
       and exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname = 'http_post') then
      execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into tok using 'github_dispatch_token';
      if tok is null then
        why := 'no github_dispatch_token in vault';
      else
        execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        using 'https://api.github.com/repos/2MMisha/etude/actions/workflows/deploy.yml/dispatches',
          jsonb_build_object('ref', 'main'),
          jsonb_build_object('Accept', 'application/vnd.github+json', 'Authorization', 'Bearer ' || tok,
            'User-Agent', 'etude-crm', 'X-GitHub-Api-Version', '2022-11-28', 'Content-Type', 'application/json');
        why := 'asked';
      end if;
    else
      why := 'no pg_net or vault';
    end if;
  exception when others then
    why := sqlerrm;
  end;
  update public.site_rebuild set asked_at = now(), note = why where id = 1;
  return why;
end $$;
revoke all on function public.site_rebuild_check(interval) from public, anon, authenticated;

-- Every five minutes, where pg_cron exists.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('etude-site-rebuild', '*/5 * * * *', 'select public.site_rebuild_check()');
  end if;
end $$;
