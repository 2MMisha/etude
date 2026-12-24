-- A student's personal link opens without a login, so without one it no longer
-- says anything private (owner, 2026-12-24): only the name, which forms are
-- needed and which are sent. The ID, date of birth, address, contacts, the
-- account holder's details and every earlier answer (the health form too) come
-- only to staff, the student's family and the student's own login ("full").
-- Sending a form through the link works as before. ASCII only.

create or replace function public.student_by_token(tok uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'full', who.known, 'full_name', s.full_name, 'full_name_en', s.full_name_en, 'adult', public.adult(s.birth_date),
    'needed', public.forms_needed(s), 'kind', s.kind,
    'groups', coalesce((select jsonb_agg(g.name order by g.name) from public.groups g where not g.archived), '[]'),
    'docs', public.public_docs()
  ) || case when who.known then jsonb_build_object(
    'birth_date', s.birth_date, 'id_number', s.id_number, 'address', s.address, 'phone', s.phone, 'email', s.email, 'is_holder', s.is_holder,
    'holder', jsonb_build_object('full_name', c.full_name, 'full_name_en', c.full_name_en, 'phone', c.phone, 'email', c.email, 'relation', c.relation),
    'forms', public.form_states(s.id),
    'last', coalesce((select jsonb_object_agg(f.form, f.answers) from (
        select distinct on (form) form, answers from public.student_forms where student_id = s.id order by form, submitted_at desc
      ) f), '{}')
  ) else jsonb_build_object(
    -- Not form_states(): who signed and the "contact needed" mark (a health answer) stay out.
    'holder', '{}'::jsonb, 'last', '{}'::jsonb,
    'forms', coalesce((select jsonb_object_agg(f.form, jsonb_build_object('at', f.submitted_at, 'needs_update', f.needs_update)) from (
        select distinct on (form) form, submitted_at, needs_update from public.student_forms where student_id = s.id order by form, submitted_at desc
      ) f), '{}')
  ) end
  from public.students s
  join public.clients c on c.id = s.client_id
  cross join lateral (select coalesce(public.is_staff(), false) or s.id in (select public.my_students()) as known) who
  where s.form_token = tok and not s.archived and c.approved;
$$;
