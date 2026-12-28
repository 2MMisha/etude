-- Nicknames (owner): a student typed by a nickname, or in another language or
-- spelling, is chosen by hand once, and that spelling is kept so it is found next
-- time. It only suggests; a person still chooses. student_hints() also gives the
-- students of recent lessons, so a trainer's own come first. ASCII only.

create table public.student_nicknames (
  id uuid primary key default gen_random_uuid(),
  nick text not null check (length(nick) between 2 and 40),
  student_id uuid not null references public.students (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (nick, student_id)
);
alter table public.student_nicknames enable row level security;
revoke all on public.student_nicknames from anon, authenticated;
grant select, insert, update, delete on public.student_nicknames to authenticated;
create policy "staff only" on public.student_nicknames for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create trigger log_change after insert or update or delete on public.student_nicknames for each row execute function public.log_change();

-- Staff and linked trainers: all nicknames, and the students of the last 120 days'
-- lessons (and those ahead), most lessons first; a trainer's own lessons only.
create function public.student_hints() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_staff() or public.my_trainer_id() is not null then jsonb_build_object(
    'nicks', coalesce((
      select jsonb_agg(jsonb_build_object('nick', n.nick, 'student_id', n.student_id) order by n.created_at)
      from public.student_nicknames n join public.students s on s.id = n.student_id
      where not s.archived), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(r.student_id order by r.lessons desc, r.last desc)
      from (
        select ls.student_id, count(*) as lessons, max(l.held_on) as last
        from public.lessons l
        join public.lesson_students ls on ls.lesson_id = l.id
        join public.students s on s.id = ls.student_id
        where not s.archived and l.status <> 'cancelled' and l.held_on >= current_date - 120
          and (public.my_trainer_id() is null or l.trainer_id = public.my_trainer_id())
        group by ls.student_id) r), '[]'::jsonb))
  else '{"nicks": [], "recent": []}'::jsonb end
$$;
revoke all on function public.student_hints() from public, anon;
grant execute on function public.student_hints() to authenticated;

create function public.remember_name(typed text, sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n text := lower(btrim(regexp_replace(typed, '\s+', ' ', 'g')));
begin
  if not (coalesce(public.is_staff(), false) or public.my_trainer_id() is not null) then
    raise exception 'staff and trainers only';
  end if;
  insert into public.student_nicknames (nick, student_id)
  select n, s.id from public.students s
  where s.id = sid and not s.archived and length(n) between 2 and 40
  on conflict do nothing;
end $$;
revoke all on function public.remember_name(text, uuid) from public, anon;
grant execute on function public.remember_name(text, uuid) to authenticated;
