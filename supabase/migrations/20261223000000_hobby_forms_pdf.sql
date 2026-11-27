-- Hobby students register differently (owner, 2026-11-27): for now they fill
-- no appendices online; the family uploads all the forms as one PDF from the
-- family account (an electronic hobby form comes later).
--   * family_me / student_by_token: a hobby student needs no appendices
--     ('needed' is empty) and the page learns 'kind' and whether the PDF is in.
--   * submit_student_form refuses a hobby student's appendix.
--   * family_forms_pdf(sid, path): the family records the file it uploaded.
--   * Storage: an approved family may add files to the private "forms"
--     bucket under its own hobby student's folder (<student id>/...). It
--     cannot read, change or remove them; staff can (policies of 20261222).
-- ASCII only.

create function public.forms_needed(s public.students) returns text[]
language sql stable set search_path = '' as $$
  select case when s.kind = 'hobby' then '{}'::text[] else public.forms_for(s.birth_date) end;
$$;

create or replace function public.family_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when c.id is null then null else jsonb_build_object(
    'approved', c.approved,
    'holder', jsonb_build_object('full_name', c.full_name, 'full_name_en', c.full_name_en, 'phone', c.phone, 'email', c.email,
      'birth_date', c.birth_date, 'address', c.address, 'relation', c.relation),
    'students', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'full_name', s.full_name, 'full_name_en', s.full_name_en, 'birth_date', s.birth_date, 'phone', s.phone,
        'email', s.email, 'address', s.address, 'id_number', s.id_number, 'relation', s.relation, 'is_holder', s.is_holder,
        'token', s.form_token, 'needed', public.forms_needed(s), 'forms', public.form_states(s.id),
        'kind', s.kind, 'pdf', s.forms_pdf <> '')
        order by s.created_at)
      from public.students s where s.client_id = c.id and not s.archived and c.approved), '[]'))
  end
  from (select 1) x left join public.clients c on c.id = public.my_family();
$$;

create or replace function public.student_by_token(tok uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'full_name', s.full_name, 'full_name_en', s.full_name_en, 'birth_date', s.birth_date, 'adult', public.adult(s.birth_date),
    'id_number', s.id_number, 'address', s.address, 'phone', s.phone, 'email', s.email, 'is_holder', s.is_holder,
    'holder', jsonb_build_object('full_name', c.full_name, 'full_name_en', c.full_name_en, 'phone', c.phone, 'email', c.email, 'relation', c.relation),
    'needed', public.forms_needed(s), 'forms', public.form_states(s.id), 'kind', s.kind,
    'last', coalesce((select jsonb_object_agg(f.form, f.answers) from (
        select distinct on (form) form, answers from public.student_forms where student_id = s.id order by form, submitted_at desc
      ) f), '{}'),
    'groups', coalesce((select jsonb_agg(g.name order by g.name) from public.groups g where not g.archived), '[]'),
    'docs', public.public_docs()
  )
  from public.students s join public.clients c on c.id = s.client_id
  where s.form_token = tok and not s.archived and c.approved;
$$;

create or replace function public.submit_student_form(tok uuid, f text, answers jsonb, lang text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  at timestamptz;
  sid uuid;
begin
  select s.id into sid from public.students s join public.clients c on c.id = s.client_id where s.form_token = tok and c.approved;
  if sid is null then
    raise exception 'this link is not active';
  end if;
  if exists (select 1 from public.students s where s.id = sid and s.kind = 'hobby') then
    raise exception 'a hobby student hands in the forms as one PDF';
  end if;
  at := public.submit_student_form_unchecked(tok, f, answers, lang);
  perform public.student_from_answers(sid, answers);
  return at;
end $$;

-- May the signed-in family put this file in the forms bucket? Only under its own hobby student's folder.
create function public.family_may_upload(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.family_approved() and exists (
    select 1 from public.students s
    where s.id::text = split_part(path, '/', 1) and s.client_id = public.my_family() and s.kind = 'hobby' and not s.archived);
$$;

create function public.family_forms_pdf(sid uuid, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if split_part(path, '/', 1) <> sid::text or path !~ '^[0-9a-f-]{36}/[0-9]+\.pdf$' or not public.family_may_upload(path) then
    raise exception 'not allowed';
  end if;
  update public.students set forms_pdf = path where id = sid;
end $$;

revoke all on function public.forms_needed(public.students), public.family_may_upload(text), public.family_forms_pdf(uuid, text) from public, anon;
grant execute on function public.forms_needed(public.students), public.family_may_upload(text), public.family_forms_pdf(uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute $p$create policy "forms: family adds its hobby student's PDF" on storage.objects for insert to authenticated
      with check (bucket_id = 'forms' and public.family_may_upload(name))$p$;
  end if;
end $$;
