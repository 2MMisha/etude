-- The electronic HOBBY contract (owner, 2026-12-08). A hobby student (students.kind
-- = 'hobby') signs it from the student's link (/student/family/#/s/<token>/hobby):
-- new or continuing participant, the six details, five confirmations and the final
-- one, a drawn signature. The studio signs afterwards in the CRM; until then the
-- contract waits for the studio's signature.
--   * settings 'hobby_contract': the text version in force, its dates, the prices
--     of each variant and the bank details. Prices and bank details are typed in
--     the CRM Settings (this repo is public), so they start empty here.
--   * contracts: one row per signing. It keeps the terms as they were at that
--     moment (prices, dates, bank), so later changes in Settings do not touch it.
--     Nobody can change or delete it through the API: no grants, no policies but
--     staff reading; the studio's signature is added once by studio_sign_contract.
--     ID number and birth date stay here, readable by staff only.
--   * students.contract_until: the end date of the student's newest contract; a
--     hobby student's documents are complete while it lasts (or with the PDF).
-- ASCII only.

insert into public.settings (id, value) values ('hobby_contract',
  '{"version": "hobby-2026-27-v1", "from": "2026-09-01", "to": "2027-08-31", "new": {}, "continuing": {}, "bank": {}}')
on conflict (id) do nothing;

alter table public.students add column contract_until date;

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  kind text not null check (kind in ('hobby_new', 'hobby_continuing')),
  version text not null,
  terms jsonb not null,
  fields jsonb not null,
  checks jsonb not null,
  signature text not null,
  lang text not null default 'he',
  signed_at timestamptz not null default now(),
  studio_name text,
  studio_signature text,
  studio_signed_at timestamptz,
  studio_by uuid
);
create index contracts_student on public.contracts (student_id);
alter table public.contracts enable row level security;
create policy "contracts: staff read" on public.contracts for select to authenticated using (public.is_staff());
revoke all on public.contracts from anon, authenticated;
grant select on public.contracts to authenticated;
create trigger log_change after insert or update or delete on public.contracts
  for each row execute function public.log_change();

-- An Israeli ID number (teudat zehut): 9 digits with its check digit.
create function public.valid_tz(t text) returns boolean
language sql immutable set search_path = '' as $$
  select t ~ '^[0-9]{9}$' and t <> '000000000' and (
    select sum(case when d > 9 then d - 9 else d end)
    from (select substr(t, i, 1)::int * (2 - i % 2) d from generate_series(1, 9) i) x) % 10 = 0;
$$;

-- What the contract page needs for one hobby student's link: the terms in force,
-- the contracts already signed (no details), and whether they signed a contract
-- of an earlier year (then "continuing" is chosen for them; they can change it).
create function public.hobby_contract_page(tok uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'terms', t.value,
    'signed', coalesce((select jsonb_agg(jsonb_build_object('kind', k.kind, 'version', k.version, 'signed_at', k.signed_at,
        'studio', k.studio_signed_at is not null) order by k.signed_at desc)
      from public.contracts k where k.student_id = s.id), '[]'),
    'continuing', exists (select 1 from public.contracts k
      where k.student_id = s.id and (k.terms ->> 'to')::date < (t.value ->> 'from')::date))
  from public.students s
  join public.clients c on c.id = s.client_id
  join public.settings t on t.id = 'hobby_contract'
  where s.form_token = tok and not s.archived and c.approved and s.kind = 'hobby';
$$;

create function public.sign_hobby_contract(tok uuid, k text, f jsonb, ch jsonb, sig text, lang text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  st public.students;
  t jsonb;
  tz text := coalesce(f ->> 'teudatZehut', '');
  he text := trim(coalesce(f ->> 'fullNameHe', ''));
  ph text := regexp_replace(coalesce(f ->> 'phone', ''), '[ ()-]', '', 'g');
  em text := trim(coalesce(f ->> 'email', ''));
  bd date;
  cid uuid;
begin
  select s.* into st from public.students s join public.clients c on c.id = s.client_id
  where s.form_token = tok and not s.archived and c.approved;
  if st.id is null then raise exception 'this link is not active'; end if;
  if st.kind <> 'hobby' then raise exception 'only a hobby student signs this contract'; end if;
  if (select count(*) from public.contracts where student_id = st.id and signed_at > now() - interval '1 day') >= 5 then
    raise exception 'too many signings today';
  end if;
  if k is null or k not in ('new', 'continuing') then raise exception 'choose: new or continuing'; end if;
  select value into t from public.settings where id = 'hobby_contract';
  if coalesce(t -> k ->> 'full', '') = '' or coalesce(t -> k ->> 'half', '') = '' or coalesce(t -> k ->> 'single', '') = '' then
    raise exception 'the studio has not set the prices yet';
  end if;
  -- The same checks as the page, here because the page can be bypassed.
  if length(trim(coalesce(f ->> 'fullName', ''))) not between 2 and 200 then raise exception 'full name is missing'; end if;
  if he !~ '^[א-ת׳״''" .-]+$' or he !~ '[א-ת]' or length(he) > 200 then
    raise exception 'full name in Hebrew letters is missing';
  end if;
  if tz !~ '^[0-9]{1,9}$' or not public.valid_tz(lpad(tz, 9, '0')) then raise exception 'ID number is not valid'; end if;
  tz := lpad(tz, 9, '0');
  begin
    bd := (f ->> 'birthDate')::date;
  exception when others then
    raise exception 'date of birth is not valid';
  end;
  if bd is null or bd >= current_date or bd < date '1900-01-01' then raise exception 'date of birth is not valid'; end if;
  if ph !~ '^(\+972|972|0)([23489]|5[0-9]|7[0-9])[0-9]{7}$' then raise exception 'phone is not valid'; end if;
  if em !~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' or length(em) > 200 then raise exception 'email is not valid'; end if;
  if jsonb_typeof(ch) is distinct from 'array' or jsonb_array_length(ch) <> 6
     or exists (select 1 from jsonb_array_elements(ch) e where e <> 'true'::jsonb) then
    raise exception 'every confirmation must be ticked';
  end if;
  if sig !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(sig) > 400000 then raise exception 'the signature is missing'; end if;

  insert into public.contracts (student_id, kind, version, terms, fields, checks, signature, lang)
  values (st.id, 'hobby_' || k, t ->> 'version',
    jsonb_build_object('from', t -> 'from', 'to', t -> 'to', 'prices', t -> k, 'bank', t -> 'bank'),
    jsonb_build_object('fullName', trim(f ->> 'fullName'), 'fullNameHe', he, 'teudatZehut', tz, 'birthDate', bd, 'phone', f ->> 'phone', 'email', em),
    ch, sig, case when lang in ('he', 'ru', 'en') then lang else 'he' end)
  returning id into cid;
  update public.students set
    contract_until = greatest(contract_until, (t ->> 'to')::date),
    id_number = coalesce(nullif(id_number, ''), tz),
    birth_date = coalesce(birth_date, bd),
    email = coalesce(nullif(email, ''), em)
  where id = st.id;
  return cid;
end $$;

-- The studio signs once, after the participant.
create function public.studio_sign_contract(cid uuid, name text, sig text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'staff only'; end if;
  if length(trim(coalesce(name, ''))) < 2 then raise exception 'the name is missing'; end if;
  if sig !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(sig) > 400000 then raise exception 'the signature is missing'; end if;
  update public.contracts set studio_name = trim(name), studio_signature = sig, studio_signed_at = now(), studio_by = (select auth.uid())
  where id = cid and studio_signed_at is null;
  if not found then raise exception 'already signed by the studio'; end if;
end $$;

-- Joining a student record into an existing one takes its contracts along (staff have no
-- write rights on contracts, so this runs as the owner; the staff check stays first).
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
  update public.contracts set student_id = into_id where student_id = from_id;
  tok := a.form_token;
  delete from public.students where id = from_id; -- refused if the online record already has charges or lessons
  update public.students t set
    full_name_en = case when t.full_name_en = '' then a.full_name_en else t.full_name_en end,
    birth_date = coalesce(t.birth_date, a.birth_date),
    id_number = case when t.id_number = '' then a.id_number else t.id_number end,
    address = case when t.address = '' then a.address else t.address end,
    phone = case when t.phone = '' then a.phone else t.phone end,
    email = case when t.email = '' then a.email else t.email end,
    relation = a.relation, is_holder = a.is_holder, form_token = tok, -- the family's link keeps working
    contract_until = greatest(t.contract_until, a.contract_until)
  where t.id = into_id;
end $$;

-- The family page learns until when a hobby student's contract runs.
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
        'kind', s.kind, 'pdf', s.forms_pdf <> '', 'contract_until', s.contract_until,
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
    'pdf', s.forms_pdf <> '', 'contract_until', s.contract_until, 'family', c.full_name, 'family_en', c.full_name_en)
  from public.students s join public.clients c on c.id = s.client_id
  where s.user_id = (select auth.uid()) and not s.archived and c.approved and not c.archived;
$$;

revoke all on function public.valid_tz(text), public.hobby_contract_page(uuid),
  public.sign_hobby_contract(uuid, text, jsonb, jsonb, text, text), public.studio_sign_contract(uuid, text, text) from public, anon, authenticated;
grant execute on function public.hobby_contract_page(uuid), public.sign_hobby_contract(uuid, text, jsonb, jsonb, text, text) to anon, authenticated;
grant execute on function public.studio_sign_contract(uuid, text, text) to authenticated;
