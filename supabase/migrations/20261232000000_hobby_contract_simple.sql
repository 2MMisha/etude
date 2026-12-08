-- The HOBBY contract made simpler (owner, 2026-12-08): no drawn signature and no
-- studio signature. The participant ticks the confirmations, gives the details and
-- types their full name at the bottom; the date is the day it is sent.
--   * sign_hobby_contract: sig is now that typed full name (contracts.signature).
--   * studio_sign_contract is dropped; the studio_* columns stay empty.
--   * family_save_student: when the family adds a student it says which groups,
--     HOBBY or the others ({"kind": "hobby"}); only on adding, later only staff
--     change it in the CRM.
-- ASCII only.

drop function public.studio_sign_contract(uuid, text, text);

create or replace function public.sign_hobby_contract(tok uuid, k text, f jsonb, ch jsonb, sig text, lang text) returns uuid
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
  sig := trim(coalesce(sig, ''));
  if length(sig) not between 2 and 200 then raise exception 'type your full name to sign'; end if;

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

create or replace function public.family_save_student(sid uuid, s jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare kept uuid;
begin
  if public.my_family() is not null and not public.family_approved() then
    raise exception 'the studio has not approved this registration yet';
  end if;
  kept := public.family_save_student_unchecked(sid, s);
  if sid is null and s ->> 'kind' = 'hobby' then
    update public.students set kind = 'hobby' where id = kept;
  end if;
  return kept;
end $$;
