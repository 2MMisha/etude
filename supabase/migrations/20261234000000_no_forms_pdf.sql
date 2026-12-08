-- No PDF of filled-in forms any more (owner, 2026-12-08): a form filled in by hand
-- is typed into the ordinary form by staff (Registration tab, "Fill in"). Nothing was
-- ever uploaded (0 files, 0 students with forms_pdf on 2026-12-08), so this removes
-- the upload: the family's upload rule and functions, the staff rules on the
-- private "forms" bucket, and students.forms_pdf. The empty bucket stays, closed.
-- The "handed in on paper" mark (forms_on_paper) stays. ASCII only.

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute $p$drop policy if exists "forms: family adds its hobby student's PDF" on storage.objects$p$;
    execute $p$drop policy if exists "forms: staff add" on storage.objects$p$;
    execute $p$drop policy if exists "forms: staff change" on storage.objects$p$;
    execute $p$drop policy if exists "forms: staff remove" on storage.objects$p$;
    execute $p$drop policy if exists "forms: staff read" on storage.objects$p$;
  end if;
end $$;

drop function public.family_forms_pdf(uuid, text);
drop function public.family_may_upload(text);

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
        'kind', s.kind, 'member', s.user_id is not null, 'invite', s.invite_token)
        order by s.created_at)
      from public.students s where s.client_id = c.id and not s.archived and c.approved), '[]'))
  end
  from (select 1) x left join public.clients c on c.id = public.my_family();
$$;

create or replace function public.member_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'full_name', s.full_name, 'full_name_en', s.full_name_en, 'birth_date', s.birth_date,
    'token', s.form_token, 'needed', public.forms_needed(s), 'forms', public.form_states(s.id), 'kind', s.kind,
    'family', c.full_name, 'family_en', c.full_name_en)
  from public.students s join public.clients c on c.id = s.client_id
  where s.user_id = (select auth.uid()) and not s.archived and c.approved and not c.archived;
$$;

alter table public.students drop column forms_pdf;
