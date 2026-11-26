-- Registration forms on paper, their scan, and two kinds of student (owner, 2026-11-27):
--   * forms_on_paper(sid, d): staff record that the student's forms were
--     handed in on paper on date d. Each form the student needs gets a row in
--     student_forms dated d, with answers {"_paper": true} and signed_by
--     'paper', so every screen (CRM lists, the bell, notifications, the
--     family's app) counts them as sent, and they need renewing after 12
--     months like any other. forms_on_paper_undo(sid) takes those rows away.
--   * students.forms_pdf: the scanned forms as one PDF, in the private Storage
--     bucket "forms" (staff only: they hold health details), by its path.
--   * students.kind: 'regular' or 'hobby'.
-- ASCII only.

alter table public.students
  add column forms_pdf text not null default '',
  add column kind text not null default 'regular' check (kind in ('regular', 'hobby'));

create function public.forms_on_paper(sid uuid, d date default null) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  insert into public.student_forms (student_id, form, answers, signed_by, submitted_at)
  select s.id, f, '{"_paper": true}'::jsonb, 'paper',
    (coalesce(d, (now() at time zone 'Asia/Jerusalem')::date) + time '12:00') at time zone 'Asia/Jerusalem'
  from public.students s cross join unnest(public.forms_for(s.birth_date)) f
  where s.id = sid;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'no such student'; end if;
  return n;
end $$;

create function public.forms_on_paper_undo(sid uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  delete from public.student_forms where student_id = sid and answers ? '_paper';
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.forms_on_paper(uuid, date), public.forms_on_paper_undo(uuid) from public, anon;
grant execute on function public.forms_on_paper(uuid, date), public.forms_on_paper_undo(uuid) to authenticated;

-- The scans: a private bucket, staff only (read through a short-lived signed link).
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('forms', 'forms', false, 20971520, array['application/pdf'])
    on conflict (id) do nothing;
    execute $p$create policy "forms: staff add" on storage.objects for insert to authenticated with check (bucket_id = 'forms' and public.is_staff())$p$;
    execute $p$create policy "forms: staff change" on storage.objects for update to authenticated using (bucket_id = 'forms' and public.is_staff())$p$;
    execute $p$create policy "forms: staff remove" on storage.objects for delete to authenticated using (bucket_id = 'forms' and public.is_staff())$p$;
    execute $p$create policy "forms: staff read" on storage.objects for select to authenticated using (bucket_id = 'forms' and public.is_staff())$p$;
  end if;
end $$;
