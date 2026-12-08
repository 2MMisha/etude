-- The HOBBY contract becomes an ordinary form (owner, 2026-12-08: "as we always
-- did": the same form screen in he / ru / en, each reader sees their own language,
-- confirmed with a typed full name and the date). A hobby student needs one form,
-- 'hobby', stored in student_forms like the appendices; the separate contract
-- (table, functions, two-column page) of 20261231 / 20261232 is removed.
--   * forms_needed: a hobby student needs {hobby}; the others as before.
--   * submit_student_form: checks the form against forms_needed (so a hobby student
--     sends only 'hobby' and the others never do); for 'hobby' it adds _terms, the
--     prices of the chosen variant, the dates and the bank details as they are now,
--     so the stored form keeps them whatever Settings say later.
--   * hobby_terms(tok): what the form page shows in the text (prices, dates, bank).
--   * forms_on_paper counts the forms this student needs (hobby too).
--   * The settings row 'hobby_contract' stays (Settings, HOBBY contract card) and
--     gains "groups": {group name: "new" | "continuing"} (owner: the group decides
--     the prices; Hobby Solo Beg is new, Hobby Solo Adv continuing). The form asks
--     the group; its variant gives the subtitle and the prices, and the student is
--     enrolled in that group (enroll_from_form, as appendix 1 does).
-- ASCII only.

alter table public.student_forms drop constraint student_forms_form_check;
alter table public.student_forms add constraint student_forms_form_check check (form in ('f1', 'f2', 'f3', 'f4', 'f6', 'f7', 'hobby'));

create or replace function public.forms_needed(s public.students) returns text[]
language sql stable set search_path = '' as $$
  select case when s.kind = 'hobby' then '{hobby}'::text[] else public.forms_for(s.birth_date) end;
$$;

create or replace function public.submit_student_form_unchecked(tok uuid, f text, answers jsonb, lang text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  s public.students;
  signer text := public.clean(answers ->> '_signed_by', 120);
  at timestamptz;
begin
  select * into s from public.students where form_token = tok and not archived;
  if not found then raise exception 'this link is not active'; end if;
  if not (f = any (public.forms_needed(s))) then raise exception 'this form is not needed for this student'; end if;
  if jsonb_typeof(answers) <> 'object' or length(answers::text) > 20000 then raise exception 'the form is too long'; end if;
  if length(signer) < 2 then raise exception 'the name of who confirms is needed'; end if;
  if (select count(*) from public.student_forms where student_id = s.id and submitted_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many forms sent, try again later';
  end if;
  insert into public.student_forms (student_id, form, answers, signed_by, lang)
  values (s.id, f, answers, signer, case when lang in ('he', 'ru', 'en') then lang else 'he' end)
  returning submitted_at into at;
  return at;
end $$;

create or replace function public.submit_student_form(tok uuid, f text, answers jsonb, lang text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  at timestamptz;
  sid uuid;
  t jsonb;
  k text;
begin
  select s.id into sid from public.students s join public.clients c on c.id = s.client_id where s.form_token = tok and c.approved;
  if sid is null then
    raise exception 'this link is not active';
  end if;
  if f = 'hobby' then
    select value into t from public.settings where id = 'hobby_contract';
    k := t -> 'groups' ->> btrim(coalesce(answers ->> 'group', ''));
    if k is null or k not in ('new', 'continuing') then raise exception 'choose your group'; end if;
    if coalesce(t -> k ->> 'full', '') = '' or coalesce(t -> k ->> 'half', '') = '' or coalesce(t -> k ->> 'single', '') = '' then
      raise exception 'the studio has not set the prices yet';
    end if;
    answers := answers || jsonb_build_object('kind', k, '_terms', jsonb_build_object(
      'version', t -> 'version', 'from', t -> 'from', 'to', t -> 'to', 'prices', t -> k, 'bank', t -> 'bank'));
  end if;
  at := public.submit_student_form_unchecked(tok, f, answers, lang);
  perform public.student_from_answers(sid, answers);
  return at;
end $$;

create function public.hobby_terms(tok uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select t.value
  from public.students s
  join public.clients c on c.id = s.client_id
  join public.settings t on t.id = 'hobby_contract'
  where s.form_token = tok and not s.archived and c.approved and s.kind = 'hobby';
$$;
revoke all on function public.hobby_terms(uuid) from public, anon, authenticated;
grant execute on function public.hobby_terms(uuid) to anon, authenticated;

create or replace function public.forms_on_paper(sid uuid, d date default null) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  insert into public.student_forms (student_id, form, answers, signed_by, submitted_at)
  select s.id, f, '{"_paper": true}'::jsonb, 'paper',
    (coalesce(d, (now() at time zone 'Asia/Jerusalem')::date) + time '12:00') at time zone 'Asia/Jerusalem'
  from public.students s cross join unnest(public.forms_needed(s)) f
  where s.id = sid;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'no such student'; end if;
  return n;
end $$;

-- The group chosen in the HOBBY form enrols the student, like appendix 1.
create or replace function public.enroll_from_form() returns trigger
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  if new.form not in ('f1', 'hobby') then return null; end if;
  select g.id into gid from public.groups g
  where not g.archived and g.name = btrim(coalesce(new.answers ->> 'group', ''))
  limit 1;
  if gid is not null then
    insert into public.enrollments (student_id, group_id) values (new.student_id, gid)
    on conflict (student_id, group_id) do nothing;
  end if;
  return null;
end $$;

-- Which prices each HOBBY group has (changed later in Settings).
update public.settings set value = value || jsonb_build_object('groups', coalesce((
  select jsonb_object_agg(g.name, case when g.name = 'Hobby Solo Beg' then 'new' else 'continuing' end)
  from public.groups g where not g.archived and g.name in ('Hobby Solo Beg', 'Hobby Solo Adv')), '{}'))
where id = 'hobby_contract' and not value ? 'groups';

-- What 20261231 added and is no longer used goes, after the functions that read it.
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
        'kind', s.kind, 'pdf', s.forms_pdf <> '',
        'member', s.user_id is not null, 'invite', s.invite_token)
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
    'pdf', s.forms_pdf <> '', 'family', c.full_name, 'family_en', c.full_name_en)
  from public.students s join public.clients c on c.id = s.client_id
  where s.user_id = (select auth.uid()) and not s.archived and c.approved and not c.archived;
$$;

create or replace function public.merge_student(from_id uuid, into_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.students;
  tok uuid;
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  select * into a from public.students where id = from_id;
  if a.id is null or from_id = into_id or not exists (select 1 from public.students where id = into_id) then raise exception 'no such student'; end if;
  update public.student_forms set student_id = into_id where student_id = from_id;
  update public.student_notes set student_id = into_id where student_id = from_id;
  tok := a.form_token;
  delete from public.students where id = from_id; -- refused if the online record already has charges or lessons
  update public.students t set
    full_name_en = case when t.full_name_en = '' then a.full_name_en else t.full_name_en end,
    birth_date = coalesce(t.birth_date, a.birth_date),
    id_number = case when t.id_number = '' then a.id_number else t.id_number end,
    address = case when t.address = '' then a.address else t.address end,
    phone = case when t.phone = '' then a.phone else t.phone end,
    email = case when t.email = '' then a.email else t.email end,
    relation = a.relation, is_holder = a.is_holder, form_token = tok -- the family's link keeps working
  where t.id = into_id;
end $$;

drop function public.hobby_contract_page(uuid);
drop function public.sign_hobby_contract(uuid, text, jsonb, jsonb, text, text);
drop function public.valid_tz(text);
drop table public.contracts;
alter table public.students drop column contract_until;
