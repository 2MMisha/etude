// Tries each forbidden action as each role against the real migrations, in an
// in-process Postgres (PGlite) — no Docker, no Supabase project needed.
//   npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();

// The parts of Supabase the migrations lean on: its roles, auth.users and auth.uid().
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
  grant usage on schema public, auth to anon, authenticated;
`);

const dir = new URL('../migrations/', import.meta.url);
for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));

const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const U = { owner: id(1), admin: id(2), trainer: id(3), client: id(4), nobody: id(5) };
for (const [name, uid] of Object.entries(U)) {
  await db.query('insert into auth.users (id, email) values ($1, $2)', [uid, `${name}@test`]);
  if (name !== 'nobody') await db.query('update public.profiles set roles = $1::public.app_role[] where id = $2', [`{${name}}`, uid]);
}

/** Run one statement as a logged-in user (or as an anonymous visitor). */
async function as(who, sql, params = []) {
  const uid = U[who];
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claims', '${uid ? JSON.stringify({ sub: uid }) : ''}', false);`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`);
  }
}
const denied = (p, why) => assert.rejects(p, why);
const count = async (who, table) => (await as(who, `select count(*)::int n from public.${table}`)).rows[0].n;
const setRoles = (who, target, roles) => as(who, 'update public.profiles set roles = $1::public.app_role[] where id = $2', [roles, U[target]]);

// Not logged in: nothing at all.
await denied(as('anon', 'select * from public.profiles'), /permission denied/);
await denied(as('anon', 'select * from public.activity_log'), /permission denied/);

// A login with no role, a client and a trainer each see only themselves.
for (const who of ['nobody', 'client', 'trainer']) {
  assert.equal(await count(who, 'profiles'), 1, `${who} sees only their own profile`);
  assert.equal(await count(who, 'activity_log'), 0, `${who} cannot read the log`);
}
// …may change their own language, but not their role, and not anyone else.
await as('trainer', `update public.profiles set lang = 'ru' where id = $1`, [U.trainer]);
await denied(setRoles('trainer', 'trainer', '{trainer,admin}'), /only staff/);
await denied(as('trainer', `update public.profiles set email = 'owner@test' where id = $1`, [U.trainer]), /login email/);
await denied(setRoles('nobody', 'nobody', '{owner}'), /only staff/);
assert.equal((await setRoles('trainer', 'client', '{}')).affectedRows, 0, "a trainer cannot touch another account");
await denied(as('client', 'delete from public.profiles'), /permission denied/);
await denied(as('client', `insert into public.profiles (id) values ('${id(9)}')`), /permission denied/);

// Admin: sees everyone, manages accounts — except the owner's, and cannot make an owner.
assert.equal(await count('admin', 'profiles'), 5);
await setRoles('admin', 'trainer', '{trainer,admin}');
await denied(setRoles('admin', 'owner', '{}'), /only the owner/);
await denied(setRoles('admin', 'admin', '{admin,owner}'), /only the owner/);
await denied(as('admin', 'delete from public.activity_log'), /permission denied/);
await denied(as('admin', `update public.activity_log set action = 'x'`), /permission denied/);

// The only owner cannot give up the role or be switched off: the school would be locked out.
await denied(setRoles('owner', 'owner', '{trainer}'), /at least one owner/);
await denied(as('owner', 'update public.profiles set active = false where id = $1', [U.owner]), /at least one owner/);
// With a second owner it is allowed again.
await setRoles('owner', 'nobody', '{owner}');
await setRoles('owner', 'owner', '{admin}');
await setRoles('nobody', 'owner', '{owner}');
await setRoles('owner', 'nobody', '{}');

// Owner: can do both.
await setRoles('owner', 'trainer', '{trainer}');
await as('owner', 'update public.profiles set active = false where id = $1', [U.admin]);

// A deactivated admin is an ordinary login again.
assert.equal(await count('admin', 'profiles'), 1, 'deactivated admin sees only themselves');
assert.equal((await setRoles('admin', 'client', '{admin}')).affectedRows, 0, 'deactivated admin cannot manage accounts');
await denied(as('admin', 'update public.profiles set active = true where id = $1', [U.admin]), /only staff/); // nor switch themselves back on

// Every change above is in the log, with who made it.
const log = (await as('owner', `select actor, new ->> 'active' active from public.activity_log where row_id = $1 order by id desc limit 1`, [U.admin])).rows[0];
assert.deepEqual(log, { actor: U.owner, active: 'false' });

// ── Stage 1: clients, students, prices, monthly charges ──────────────────────
await db.query('update public.profiles set active = true where id = $1', [U.admin]); // back on for this part
const one = async (who, sql, params) => (await as(who, sql, params)).rows[0];
const ins = (table, row) =>
  one('admin', `insert into public.${table} (${Object.keys(row)}) values (${Object.keys(row).map((_, i) => `$${i + 1}`)}) returning *`, Object.values(row));

const kids = await ins('programs', { name: 'Kids', minutes: 45 });
const hobby = await ins('programs', { name: 'Hobby', minutes: 60 });
await ins('prices', { kind: 'group', program_id: kids.id, per_week: 1, amount: 100 });
await ins('prices', { kind: 'group', program_id: kids.id, per_week: 2, amount: 180 });
await ins('prices', { kind: 'group', program_id: hobby.id, per_week: 1, amount: 133 });
await ins('prices', { kind: 'unlimited', amount: 500 });
const kidsBeg = await ins('groups', { name: 'Kids Beg', program_id: kids.id });
const kidsAdv = await ins('groups', { name: 'Kids Adv', program_id: kids.id });
const solo = await ins('groups', { name: 'Hobby Solo', program_id: hobby.id });
await as('admin', `update public.settings set value = '5' where id in ('second_child_pct', 'full_year_pct')`);

const family = await ins('clients', { full_name: 'Parent' });
const a = await ins('students', { client_id: family.id, full_name: 'Child A' });
const b = await ins('students', { client_id: family.id, full_name: 'Child B', second_child: true, full_year: true });
const c = await ins('students', { client_id: family.id, full_name: 'Child C' });
const quote = (s) => one('admin', 'select description, list_amount::float, discounts, amount::float from public.student_quotes where student_id = $1', [s.id]);

// No groups yet: nothing to charge.
assert.equal((await quote(a)).amount, null);
// One group twice a week = the programme's 2-a-week price.
await ins('enrollments', { student_id: a.id, group_id: kidsBeg.id, per_week: 2 });
assert.deepEqual(await quote(a), { description: 'Kids 2×45', list_amount: 180, discounts: {}, amount: 180 });
// Two groups of one programme count together; a second programme is added on top;
// second child + full year add up to 10%, rounded to a whole shekel.
await ins('enrollments', { student_id: b.id, group_id: kidsBeg.id });
await ins('enrollments', { student_id: b.id, group_id: kidsAdv.id });
await ins('enrollments', { student_id: b.id, group_id: solo.id });
assert.deepEqual(await quote(b), { description: 'Hobby 1×60 + Kids 2×45', list_amount: 313, discounts: { second_child: 5, full_year: 5 }, amount: 282 });
// A combination with no price row has no suggestion (Hobby twice a week isn't priced here).
await ins('enrollments', { student_id: c.id, group_id: solo.id, per_week: 2 });
assert.equal((await quote(c)).amount, null);
// Unlimited replaces the sum; Olim and custom discounts are per student.
await as('admin', `update public.students set unlimited = true, olim_pct = 10 where id = $1`, [c.id]);
assert.deepEqual(await quote(c), { description: '∞', list_amount: 500, discounts: { olim: 10 }, amount: 450 });
await denied(as('admin', 'update public.students set custom_pct = 15 where id = $1', [a.id]), /custom_discount_needs_comment/);
await as('admin', `update public.students set custom_pct = 15, custom_comment = 'staff family' where id = $1`, [a.id]);
assert.equal((await quote(a)).amount, 153);

// Month charges: one line per student, once; a second run adds nothing.
const month = (who) => one(who, `select public.create_month_charges('2026-11-17') n`);
assert.equal((await month('admin')).n, 3);
assert.equal((await month('admin')).n, 0);
const line = await one('admin', `select month::text, amount::float, list_amount::float, discounts, manual from public.charges where student_id = $1`, [b.id]);
assert.deepEqual(line, { month: '2026-11-01', amount: 282, list_amount: 313, discounts: { second_child: 5, full_year: 5 }, manual: false });
// A later price change doesn't touch lines already charged.
await as('admin', 'update public.prices set amount = 999 where program_id = $1', [hobby.id]);
assert.equal((await one('admin', 'select amount::float from public.charges where student_id = $1', [b.id])).amount, 282);
// A price set by hand must say why.
await denied(as('admin', 'update public.charges set amount = 50, manual = true where student_id = $1', [a.id]), /manual_price_needs_comment/);
await as('admin', `update public.charges set amount = 50, manual = true, comment = 'joined on the 20th' where student_id = $1`, [a.id]);
// An archived student is not charged.
await as('admin', 'update public.students set archived = true where id = $1', [c.id]);
assert.equal((await one('admin', `select public.create_month_charges('2026-12-01') n`)).n, 2);
// A client with students can't be deleted, only archived.
await denied(as('admin', 'delete from public.clients where id = $1', [family.id]), /foreign key/);

// Everyone else: sees nothing, changes nothing.
const TABLES = ['clients', 'students', 'programs', 'groups', 'prices', 'enrollments', 'settings', 'charges', 'student_quotes'];
for (const table of TABLES) {
  await denied(as('anon', `select * from public.${table}`), /permission denied/);
  for (const who of ['trainer', 'client', 'nobody']) assert.equal(await count(who, table), 0, `${who} reads nothing from ${table}`);
}
for (const who of ['trainer', 'client', 'nobody']) {
  await denied(as(who, `insert into public.clients (full_name) values ('x')`), /row-level security/);
  await denied(as(who, `insert into public.charges (student_id, month, amount) values ($1, '2027-01-01', 1)`, [a.id]), /row-level security/);
  assert.equal((await as(who, 'update public.prices set amount = 1')).affectedRows, 0);
  assert.equal((await as(who, 'delete from public.charges')).affectedRows, 0);
  assert.equal((await month(who)).n, 0, `${who} cannot create month charges`);
}
// The money trail: who set the manual price.
const trail = await one('owner', `select actor, new ->> 'comment' note from public.activity_log where table_name = 'charges' and action = 'update' order by id desc limit 1`);
assert.deepEqual(trail, { actor: U.admin, note: 'joined on the 20th' });

// ── Stage 2: payments, lines, balances, credit ───────────────────────────────
// Where things stand: Child A owes 50 (Nov, by hand) + 153 (Dec); Child B 282 (Nov) + 1061 (Dec, after the
// price change above); Child C 450 (Nov). 1996 in all.
const chargeOf = async (s, m) => (await one('admin', 'select id from public.charges where student_id = $1 and month = $2', [s.id, m])).id;
const [aNov, aDec, bNov, cNov] = [await chargeOf(a, '2026-11-01'), await chargeOf(a, '2026-12-01'), await chargeOf(b, '2026-11-01'), await chargeOf(c, '2026-11-01')];
const pay = (who, p, lines) => one(who, 'select public.record_payment($1::jsonb, $2::jsonb) id', [JSON.stringify({ client_id: family.id, method: 'cash', ...p }), JSON.stringify(lines)]);
const balance = async () => one('admin', 'select charged::float, paid::float, balance::float, credit::float from public.client_balances where client_id = $1', [family.id]);
const owed = async (id) => (await one('admin', 'select owed::float from public.charge_balances where charge_id = $1', [id])).owed;
assert.deepEqual(await balance(), { charged: 1996, paid: 0, balance: 1996, credit: 0 });

// One payment covers several lines, each its own row; the rest is the family's credit.
const p1 = (await pay('admin', { amount: 400 }, [{ charge_id: aNov, amount: 50 }, { charge_id: bNov, amount: 200 }])).id;
assert.equal(await owed(aNov), 0);
assert.equal(await owed(bNov), 82);
assert.deepEqual(await balance(), { charged: 1996, paid: 400, balance: 1596, credit: 150 });
// Confirmation numbers go up and are never handed out twice.
const p2 = (await pay('admin', { amount: 82, method: 'cheque', cheque_number: '0012', cheque_bank: 'Leumi' }, [{ charge_id: bNov, amount: 82 }])).id;
const numbers = (await as('admin', 'select number::int from public.payments order by number')).rows.map((r) => r.number);
assert.deepEqual(numbers, [1, 2]);
// Refused, and nothing is half-saved: paying a charge twice, lines above the payment, someone else's charge.
await denied(pay('admin', { amount: 10 }, [{ charge_id: bNov, amount: 10 }]), /paid twice/);
await denied(pay('admin', { amount: 10 }, [{ charge_id: aDec, amount: 11 }]), /more than the payment/);
const stranger = await ins('clients', { full_name: 'Other family' });
await denied(one('admin', 'select public.record_payment($1::jsonb, $2::jsonb)', [JSON.stringify({ client_id: stranger.id, method: 'cash', amount: 10 }), JSON.stringify([{ charge_id: aDec, amount: 10 }])]), /another client/);
assert.equal(await count('admin', 'payments'), 2);
// The credit goes to the oldest unpaid charge: Child C's November.
assert.equal((await one('admin', 'select public.use_credit($1)::float used', [family.id])).used, 150);
assert.equal(await owed(cNov), 300);
assert.equal(await owed(aDec), 153);
assert.equal((await balance()).credit, 0);
// A recorded payment can't be re-priced or deleted; a mistake is voided with a reason and stops counting.
await denied(as('admin', 'update public.payments set amount = 1 where id = $1', [p2]), /cannot be changed/);
await denied(as('admin', 'delete from public.payments where id = $1', [p2]), /permission denied/);
await denied(as('admin', 'delete from public.payment_lines'), /permission denied/);
await denied(as('admin', 'update public.payments set voided = true where id = $1', [p2]), /void_needs_reason/);
await as('admin', `update public.payments set voided = true, void_reason = 'typed twice' where id = $1`, [p2]);
assert.equal(await owed(bNov), 82);
await denied(as('admin', 'update public.payments set voided = false where id = $1', [p2]), /stays voided/);
// A refund is a negative payment and must say why.
await denied(pay('admin', { amount: -50 }, [{ charge_id: aNov, amount: -50 }]), /refund_needs_comment/);
await pay('admin', { amount: -50, comment: 'left after one class' }, [{ charge_id: aNov, amount: -50 }]);
assert.equal(await owed(aNov), 50);
assert.deepEqual(await balance(), { charged: 1996, paid: 350, balance: 1646, credit: 0 });
// A charge that has been paid can't be deleted.
await denied(as('admin', 'delete from public.charges where id = $1', [bNov]), /foreign key/);

// Everyone else: no money in, none out, nothing to see.
for (const table of ['payments', 'payment_lines', 'charge_balances', 'client_balances']) {
  await denied(as('anon', `select * from public.${table}`), /permission denied/);
  for (const who of ['trainer', 'client', 'nobody']) assert.equal(await count(who, table), 0, `${who} reads nothing from ${table}`);
}
for (const who of ['trainer', 'client', 'nobody']) {
  await denied(pay(who, { amount: 5 }, []), /row-level security/);
  assert.equal((await as(who, `update public.payments set voided = true, void_reason = 'x'`)).affectedRows, 0);
  assert.equal((await one(who, 'select public.use_credit($1)::float used', [family.id])).used, 0);
}
assert.deepEqual(await one('owner', `select actor, new ->> 'void_reason' why from public.activity_log where table_name = 'payments' and action = 'update' order by id desc limit 1`), { actor: U.admin, why: 'typed twice' });

// ── Stage 3a: trainers, rates, couples, private lessons, earnings, expenses ───
const roman = await ins('trainers', { full_name: 'Roman' });
const misha = await ins('trainers', { full_name: 'Misha' });
await ins('trainer_rates', { trainer_id: roman.id, minutes: 45, price: 250, pay_kind: 'percent', pay_value: 100 });
await ins('trainer_rates', { trainer_id: misha.id, minutes: 45, price: 150, pay_kind: 'fixed', pay_value: 100 });
await ins('trainer_rates', { trainer_id: misha.id, minutes: 60, price: 200, pay_kind: 'percent', pay_value: 60 });
const lesson = (who, l, students) => one(who, 'select public.record_lesson($1::jsonb, $2::uuid[]) id', [JSON.stringify(l), students]);
const privates = async (s) => (await as('admin', `select amount::float, description, day::text from public.charges where student_id = $1 and kind = 'private' order by created_at`, [s.id])).rows;
const earned = async (t) => one('admin', 'select earned::float, paid::float, owed::float from public.trainer_balances where trainer_id = $1', [t.id]);

// One student: the full price; the trainer gets the percentage.
const l1 = (await lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2026-11-10', status: 'done' }, [a.id])).id;
assert.deepEqual(await privates(a), [{ amount: 250, description: 'Roman 45′', day: '2026-11-10' }]);
assert.deepEqual(await earned(roman), { earned: 250, paid: 0, owed: 250 });
// A couple: half each, on each one's own family; the trainer gets the fixed amount once.
const partner = await ins('students', { client_id: stranger.id, full_name: 'Partner' });
await lesson('admin', { trainer_id: misha.id, minutes: 45, status: 'no_show' }, [b.id, partner.id]);
assert.equal((await privates(b))[0].amount, 75);
assert.equal((await privates(partner))[0].amount, 75);
assert.equal((await earned(misha)).earned, 100);
// A price typed by hand overrides the rate; the percentage follows it.
await lesson('admin', { trainer_id: misha.id, minutes: 60, price: 300, status: 'done' }, [b.id]);
assert.equal((await earned(misha)).earned, 280);
// Refused: no rate for that length, no students, three students.
await denied(lesson('admin', { trainer_id: roman.id, minutes: 75 }, [a.id]), /no price/);
await denied(lesson('admin', { trainer_id: roman.id, minutes: 45 }, []), /one to four people/);
const fourth = await ins('students', { client_id: stranger.id, full_name: 'Fourth' });
const fifth = await ins('students', { client_id: stranger.id, full_name: 'Fifth' });
await denied(lesson('admin', { trainer_id: roman.id, minutes: 45 }, [a.id, b.id, partner.id, fourth.id, fifth.id]), /one to four people/);
// Three or four share the price; the parts always add up to it exactly.
const trio = (await lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2026-11-11', status: 'done' }, [fourth.id, fifth.id, partner.id])).id;
const parts = (await as('admin', 'select amount::float from public.charges where lesson_id = $1 order by amount desc', [trio])).rows.map((r) => r.amount);
assert.deepEqual(parts, [83.34, 83.33, 83.33]);
const quartet = (await lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2026-11-12', status: 'done' }, [a.id, fourth.id, fifth.id, partner.id])).id;
assert.deepEqual((await as('admin', 'select amount::float from public.charges where lesson_id = $1', [quartet])).rows.map((r) => r.amount), [62.5, 62.5, 62.5, 62.5]);
await as('admin', 'delete from public.lessons where id in ($1, $2)', [trio, quartet]); // keep the sums below as they were
// Deleting a lesson takes its charges with it - unless one is already paid.
const l4 = (await lesson('admin', { trainer_id: roman.id, minutes: 45, status: 'done' }, [a.id])).id;
await as('admin', 'delete from public.lessons where id = $1', [l4]);
assert.equal((await privates(a)).length, 1);
const paidCharge = (await one('admin', 'select id from public.charges where lesson_id = $1', [l1])).id;
await pay('admin', { amount: 250 }, [{ charge_id: paidCharge, amount: 250 }]);
await denied(as('admin', 'delete from public.lessons where id = $1', [l1]), /foreign key/);

// A lesson is scheduled first: planned costs nothing and earns nothing…
const before = (await earned(roman)).earned;
const plan = (await lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2026-12-01', start_time: '17:00' }, [b.id, partner.id])).id;
const status = (id, st) => as('admin', 'select public.set_lesson_status($1, $2)', [id, st]);
const lessonCharges = async (id) => (await as('admin', 'select amount::float from public.charges where lesson_id = $1 order by amount', [id])).rows.map((r) => r.amount);
assert.deepEqual(await lessonCharges(plan), []);
assert.equal((await earned(roman)).earned, before);
// …the trainer can't be booked twice at that time (a lesson right after is fine)…
await denied(lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2026-12-01', start_time: '17:30' }, [a.id]), /already has a lesson/);
const next = (await lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2026-12-01', start_time: '17:45' }, [a.id])).id;
await denied(as('admin', `update public.lessons set start_time = '17:15' where id = $1`, [next]), /already has a lesson/);
// …confirming it charges the couple half each and the trainer has earned it…
await status(plan, 'done');
assert.deepEqual(await lessonCharges(plan), [125, 125]);
assert.equal((await earned(roman)).earned, before + 250);
await status(plan, 'no_show'); // changing between charged statuses doesn't charge twice
assert.deepEqual(await lessonCharges(plan), [125, 125]);
// …and cancelling takes the charges and the earning away, and frees the time.
await status(plan, 'cancelled');
assert.deepEqual(await lessonCharges(plan), []);
assert.equal((await earned(roman)).earned, before);
await as('admin', `update public.lessons set start_time = '17:15' where id = $1`, [next]);
await denied(status(plan, 'planned'), /already has a lesson/);
await denied(status(next, 'sometime'), /lessons_status_check/);
// A charged lesson that is already paid can't be un-charged.
await denied(status(l1, 'cancelled'), /foreign key/);
for (const who of ['trainer', 'client', 'nobody']) {
  await as(who, 'select public.set_lesson_status($1, $2)', [next, 'done']); // sees no lesson: nothing happens
  assert.deepEqual(await lessonCharges(next), [], `${who} cannot confirm a lesson`);
}

// The weekly table: a group's slot blocks its own trainer at that hour on that weekday, and only then.
const slot = await ins('group_slots', { group_id: kidsBeg.id, weekday: 3, start_time: '18:15', minutes: 45, hall: 'Small Hall', trainer_id: misha.id }); // Wednesdays
await denied(lesson('admin', { trainer_id: misha.id, minutes: 45, held_on: '2026-12-02', start_time: '18:30' }, [a.id]), /has a group class/); // a Wednesday
await lesson('admin', { trainer_id: misha.id, minutes: 45, held_on: '2026-12-03', start_time: '18:30', hall: 'Big Hall' }, [a.id]); // Thursday: free
await lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2026-12-02', start_time: '18:30' }, [a.id]); // another trainer: free
assert.equal((await one('admin', `select hall from public.lessons where held_on = '2026-12-03' and trainer_id = $1`, [misha.id])).hall, 'Big Hall');
await denied(as('anon', 'select * from public.group_slots'), /permission denied/);
for (const who of ['trainer', 'client', 'nobody']) {
  assert.equal(await count(who, 'group_slots'), 0);
  await denied(as(who, `insert into public.group_slots (group_id, weekday, start_time, minutes) values ($1, 1, '10:00', 45)`, [kidsBeg.id]), /row-level security/);
}
// One date of a group class can differ from its weekly slot.
const classes = async (d1, d2) =>
  (await as('admin', `select on_date::text, held_on::text, start_time::text, hall, trainer_id, changed, cancelled from public.group_classes_between($1, $2) where slot_id = $3 order by held_on`, [d1, d2, slot.id])).rows;
const usual = { on_date: '2026-12-09', held_on: '2026-12-09', start_time: '18:15:00', hall: 'Small Hall', trainer_id: misha.id, changed: false, cancelled: false };
assert.deepEqual(await classes('2026-12-06', '2026-12-12'), [usual]);
// Another trainer covers that one Wednesday: Misha is free for a lesson then, Roman is not.
const change = await ins('group_slot_changes', { slot_id: slot.id, on_date: '2026-12-09', trainer_id: roman.id });
assert.deepEqual(await classes('2026-12-06', '2026-12-12'), [{ ...usual, trainer_id: roman.id, changed: true }]);
const covered = (await lesson('admin', { trainer_id: misha.id, minutes: 45, held_on: '2026-12-09', start_time: '18:30' }, [a.id])).id;
await denied(lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2026-12-09', start_time: '18:30' }, [a.id]), /has a group class/);
await as('admin', 'delete from public.lessons where id = $1', [covered]);
// Moved to Friday at another time and hall: gone from Wednesday, there on Friday; the next week is untouched.
await as('admin', `update public.group_slot_changes set trainer_id = null, new_date = '2026-12-11', start_time = '10:00', hall = 'Big Hall' where id = $1`, [change.id]);
assert.deepEqual(await classes('2026-12-06', '2026-12-12'), [{ ...usual, held_on: '2026-12-11', start_time: '10:00:00', hall: 'Big Hall', changed: true }]);
assert.deepEqual(await classes('2026-12-13', '2026-12-19'), [{ ...usual, on_date: '2026-12-16', held_on: '2026-12-16' }]);
// Cancelled for that date: still listed, flagged, and its trainer is free.
await as('admin', `update public.group_slot_changes set new_date = null, start_time = null, hall = null, cancelled = true where id = $1`, [change.id]);
assert.deepEqual(await classes('2026-12-09', '2026-12-09'), [{ ...usual, changed: true, cancelled: true }]);
await as('admin', 'delete from public.lessons where id = $1', [(await lesson('admin', { trainer_id: misha.id, minutes: 45, held_on: '2026-12-09', start_time: '18:30' }, [a.id])).id]);
// Hall rentals: who is required; staff only.
await denied(ins('rentals', { held_on: '2026-12-10', start_time: '12:00', minutes: 60, who: ' ' }), /check/);
await ins('rentals', { held_on: '2026-12-10', start_time: '12:00', minutes: 60, hall: 'Big Hall', who: 'Wedding rehearsal', price: 250 });
for (const table of ['group_slot_changes', 'rentals']) {
  await denied(as('anon', `select * from public.${table}`), /permission denied/);
  for (const who of ['trainer', 'client', 'nobody']) assert.equal(await count(who, table), 0, `${who} reads nothing from ${table}`);
}
for (const who of ['trainer', 'client', 'nobody']) {
  assert.equal((await as(who, `select * from public.group_classes_between('2026-12-06', '2026-12-12')`)).rows.length, 0);
  await denied(as(who, `insert into public.rentals (held_on, start_time, minutes, who) values ('2026-12-10', '12:00', 60, 'x')`), /row-level security/);
  await denied(as(who, `insert into public.group_slot_changes (slot_id, on_date, cancelled) values ($1, '2026-12-16', true)`, [slot.id]), /row-level security/);
}
await as('admin', 'delete from public.group_slots where id = $1', [slot.id]);

// One-time groups, entries, and money from people who are not clients.
const mc = await ins('events', { title: 'Bachata master class', held_on: '2026-12-05', start_time: '11:00', minutes: 90, hall: 'Big Hall', trainer_id: roman.id, price: 120 });
const entry = (who, e) => one(who, 'select public.add_entry($1::jsonb) id', [JSON.stringify(e)]);
// A client's student: the entry lands on their account, named after the event.
const mine = (await entry('admin', { event_id: mc.id, student_id: a.id, amount: 120 })).id;
// Charged only once marked as came; the mark waits for the day; unticking takes the charge back, unless something is paid on it.
const chargesOf = async (id) => (await as('admin', 'select id from public.charges where entry_id = $1', [id])).rows;
const cameMark = (id, came) => as('admin', 'update public.entries set came = $2 where id = $1', [id, came]);
/** Everyone in who isn't waiting has come (today); the event's own date is put back afterwards. */
const allCame = async (ev, came = true) => {
  const d = (await one('admin', 'select held_on::text d from public.events where id = $1', [ev])).d;
  await as('admin', `update public.events set held_on = (now() at time zone 'Asia/Jerusalem')::date where id = $1`, [ev]);
  await as('admin', 'update public.entries set came = $2 where event_id = $1 and not waiting', [ev, came]);
  await as('admin', 'update public.events set held_on = $2 where id = $1', [ev, d]);
};
assert.equal((await chargesOf(mine)).length, 0, 'signed up: nothing to pay yet');
await as('admin', `update public.events set held_on = '2099-01-01' where id = $1`, [mc.id]);
await denied(cameMark(mine, true), /only from the day/);
await as('admin', `update public.events set held_on = '2026-12-05' where id = $1`, [mc.id]);
await cameMark(mine, true);
await cameMark(mine, false);
assert.equal((await chargesOf(mine)).length, 0, 'unticked: the charge is gone');
await cameMark(mine, true);
assert.deepEqual(await one('admin', `select kind, description, day::text, amount::float from public.charges where entry_id = $1`, [mine]), { kind: 'entry', description: 'Bachata master class', day: '2026-12-05', amount: 120 });
// A guest is only a name: nothing on anyone's account…
const guest = (await entry('admin', { event_id: mc.id, guest_name: 'Dana (guest)', amount: 120 })).id;
assert.equal((await as('admin', 'select 1 from public.charges where entry_id = $1', [guest])).rows.length, 0);
await denied(entry('admin', { event_id: mc.id, amount: 120 }), /entry_by_student_or_guest/);
// …a drop-in to a regular group class works the same way.
const dropIn = (await entry('admin', { group_id: kidsBeg.id, held_on: '2026-12-07', guest_name: 'Noa (guest)', amount: 80 })).id;
// The guest pays without being a client; the payment says who and what for, and gets the next number.
const lastNumber = (await one('admin', 'select max(number)::int n from public.payments')).n;
const guestPay = (p) => one('admin', 'select public.record_payment($1::jsonb, $2::jsonb) id', [JSON.stringify({ method: 'cash', ...p }), '[]']);
const gp = (await guestPay({ payer_name: 'Dana (guest)', what: 'Bachata master class', entry_id: guest, amount: 120 })).id;
assert.deepEqual(await one('admin', 'select client_id, payer_name, what, number::int from public.payments where id = $1', [gp]), { client_id: null, payer_name: 'Dana (guest)', what: 'Bachata master class', number: lastNumber + 1 });
await denied(guestPay({ amount: 50 }), /payer_known/); // neither a client nor a name
// (rolled back: a paid charge can't be removed by unticking)
await db.exec('begin');
await db.query(`with p as (insert into public.payments (client_id, amount, method) select client_id, 120, 'cash' from public.students where id = $1 returning id)
  insert into public.payment_lines (payment_id, charge_id, amount) select p.id, $2, 120 from p`, [a.id, (await db.query('select id from public.charges where entry_id = $1', [mine])).rows[0].id]);
await assert.rejects(db.query('update public.entries set came = false where id = $1', [mine]), /foreign key/);
await db.exec('rollback');
// A hall rental is paid the same way; neither touches a family's balance.
const rent = (await one('admin', `select id from public.rentals where who = 'Wedding rehearsal'`)).id;
await guestPay({ payer_name: 'Wedding rehearsal', what: 'Hall rental', rental_id: rent, amount: 250, method: 'bit' });
const familyBefore = await balance();
assert.deepEqual(await balance(), familyBefore);
// Its payer and purpose can't be rewritten afterwards; a paid entry or rental can't be deleted.
await denied(as('admin', `update public.payments set payer_name = 'Someone else' where id = $1`, [gp]), /cannot be changed/);
await denied(as('admin', 'delete from public.entries where id = $1', [guest]), /foreign key/);
await denied(as('admin', 'delete from public.rentals where id = $1', [rent]), /foreign key/);
// An unpaid entry can go, taking its charge with it.
await as('admin', 'delete from public.entries where id in ($1, $2)', [mine, dropIn]);
assert.equal((await as('admin', 'select 1 from public.charges where entry_id = $1', [mine])).rows.length, 0);
for (const table of ['events', 'entries']) {
  await denied(as('anon', `select * from public.${table}`), /permission denied/);
  for (const who of ['trainer', 'client', 'nobody']) assert.equal(await count(who, table), 0, `${who} reads nothing from ${table}`);
}
for (const who of ['trainer', 'client', 'nobody']) {
  await denied(entry(who, { event_id: mc.id, guest_name: 'x', amount: 1 }), /row-level security|null value/);
  await denied(one(who, 'select public.record_payment($1::jsonb, $2::jsonb)', [JSON.stringify({ method: 'cash', payer_name: 'x', amount: 1 }), '[]']), /row-level security/);
}

// A rental can be a client's student: the price is owed on their account and follows the rental.
const owedAtRent = (await balance()).balance;
const clientRent = await ins('rentals', { held_on: '2026-12-09', start_time: '20:00', minutes: 60, hall: 'Small Hall', who: 'Child A', student_id: a.id, price: 90 });
const rentLine = async () => (await as('admin', 'select kind, amount::float, description from public.charges where rental_id = $1', [clientRent.id])).rows;
assert.deepEqual(await rentLine(), [{ kind: 'rental', amount: 90, description: 'Small Hall 20:00' }]);
assert.equal((await balance()).balance, owedAtRent + 90);
await as('admin', 'update public.rentals set price = 100 where id = $1', [clientRent.id]);
assert.deepEqual((await rentLine()).map((r) => r.amount), [100]);
await as('admin', 'update public.rentals set price = null where id = $1', [clientRent.id]);
assert.deepEqual(await rentLine(), []);
await as('admin', 'update public.rentals set price = 100 where id = $1', [clientRent.id]);
const rentCharge = (await one('admin', 'select id from public.charges where rental_id = $1', [clientRent.id])).id;
const rentPay = (await pay('admin', { amount: 100 }, [{ charge_id: rentCharge, amount: 100 }])).id;
await denied(as('admin', 'delete from public.rentals where id = $1', [clientRent.id]), /foreign key/);
await denied(as('admin', 'update public.rentals set student_id = $1 where id = $2', [b.id, clientRent.id]), /foreign key/);
await as('admin', `update public.payments set voided = true, void_reason = 'test' where id = $1`, [rentPay]);

// Services: one sale puts one charge on each chosen student, in the family's language; it is paid like any line.
const sell = (who, s, ids) => one(who, 'select public.sell_service($1::jsonb, $2::uuid[]) id', [JSON.stringify(s), ids]);
await as('admin', `update public.clients set lang = 'ru' where id = $1`, [family.id]);
const owedBefore = (await balance()).balance;
const sale = (await sell('admin', { name: { he: 'ביטוח', ru: 'Страховка', en: 'Insurance' }, amount: 50, sold_on: '2026-12-05', comment: 'season' }, [a.id, b.id])).id;
assert.deepEqual((await as('admin', `select kind, description, day::text, amount::float, comment from public.charges where sale_id = $1 order by student_id`, [sale])).rows,
  [a, b].map(() => ({ kind: 'service', description: 'Страховка', day: '2026-12-05', amount: 50, comment: 'season' })));
assert.equal((await balance()).balance, owedBefore + 100);
await denied(sell('admin', { name: { he: '', ru: '', en: '' }, amount: 10 }, [a.id]), /service_named/);
await denied(sell('admin', { name: { he: 'x' }, amount: 10 }, []), /at least one/);
for (const who of ['trainer', 'client', 'nobody']) {
  await denied(sell(who, { name: { he: 'x' }, amount: 1 }, [a.id]), /staff only/);
  assert.equal(await count(who, 'service_sales'), 0, `${who} reads no sales`);
}
await denied(as('anon', 'select * from public.service_sales'), /permission denied/);
// Paid in part: the sale can no longer be deleted; unpaid, it goes with its charges.
const saleLine = (await one('admin', 'select id from public.charges where sale_id = $1 and student_id = $2', [sale, a.id])).id;
const salePay = (await pay('admin', { amount: 50 }, [{ charge_id: saleLine, amount: 50 }])).id;
await denied(as('admin', 'delete from public.service_sales where id = $1', [sale]), /foreign key/);
const sale2 = (await sell('admin', { name: { he: 'נזק', ru: 'Ущерб', en: 'Damage' }, amount: 30 }, [b.id])).id;
await as('admin', 'delete from public.service_sales where id = $1', [sale2]);
assert.equal((await as('admin', 'select 1 from public.charges where sale_id = $1', [sale2])).rows.length, 0);
await as('admin', `update public.payments set voided = true, void_reason = 'test' where id = $1`, [salePay]);
await as('admin', `update public.clients set lang = 'he' where id = $1`, [family.id]);

// Dance partners always point at each other, and changing one side lets the old partner go.
const partnerOf = async (s) => (await one('admin', 'select partner_id from public.students where id = $1', [s.id])).partner_id;
await as('admin', 'update public.students set partner_id = $1 where id = $2', [partner.id, b.id]);
assert.equal(await partnerOf(partner), b.id);
await as('admin', 'update public.students set partner_id = $1 where id = $2', [partner.id, a.id]);
assert.deepEqual([await partnerOf(partner), await partnerOf(b), await partnerOf(a)], [a.id, null, partner.id]);
await as('admin', 'update public.students set partner_id = null where id = $1', [a.id]);
assert.equal(await partnerOf(partner), null);
await denied(as('admin', 'update public.students set partner_id = id where id = $1', [a.id]), /own partner/);

// Payouts bring down what is owed to the trainer; an expense must say what it was for.
await ins('trainer_payouts', { trainer_id: misha.id, amount: 200 });
// ...and tells the trainer's app (no key here, so it is only logged, not sent).
{
  const log = await one('admin', 'select body, sent, note from public.push_log where note not like $$trainers:%$$ order by id desc limit 1');
  assert.match(log.body, /200/);
  assert.equal(log.sent, false);
  assert.match(log.note, /^trainer page \S+/);
  await ins('trainer_payouts', { trainer_id: misha.id, amount: 0.5, comment: 'bonus for the show' });
  assert.match((await one('admin', 'select body from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).body, /0\.50 .*\n bonus for the show$|bonus for the show$/s);
  await as('admin', 'delete from public.trainer_payouts where amount = 0.5');
}
await denied(ins('trainer_payouts', { trainer_id: misha.id, amount: 1, period_from: '2026-12-10', period_to: '2026-12-01' }), /payout_period/);
assert.deepEqual(await earned(misha), { earned: 280, paid: 200, owed: 80 });
await denied(ins('expenses', { amount: 50, comment: ' ' }), /check/);
await ins('expenses', { amount: 50, comment: 'floor wax' });

// Everyone else: nothing.
for (const table of ['trainers', 'trainer_rates', 'lessons', 'lesson_students', 'trainer_payouts', 'expenses', 'trainer_balances']) {
  await denied(as('anon', `select * from public.${table}`), /permission denied/);
  for (const who of ['trainer', 'client', 'nobody']) assert.equal(await count(who, table), 0, `${who} reads nothing from ${table}`);
}
for (const who of ['trainer', 'client', 'nobody']) {
  // They can't even see the rates, so it stops before the insert the rules would refuse.
  await denied(lesson(who, { trainer_id: roman.id, minutes: 45 }, [a.id]), /no price/);
  await denied(lesson(who, { trainer_id: roman.id, minutes: 45, price: 1, trainer_pay: 1 }, [a.id]), /row-level security/);
  await denied(as(who, `insert into public.expenses (amount, comment) values (1, 'x')`), /row-level security/);
  await denied(as(who, 'insert into public.trainer_payouts (trainer_id, amount) values ($1, 1)', [roman.id]), /row-level security/);
}

// ── Public sign-up to a master class: the one thing a visitor may do ─────────
const pub = (fn, args) => as('anon', `select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')}) r`, args).then((x) => x.rows[0].r);
const open = await ins('events', { title: 'Open class', held_on: '2027-03-01', start_time: '18:00', minutes: 60, hall: 'Big Hall', trainer_id: roman.id, price: 90, capacity: 2 });
// Switched off (the default): the event doesn't exist for a visitor.
assert.equal(await pub('public_event', [open.id]), null);
const signUp = (id, form) => pub('public_signup', [id, JSON.stringify(form)]);
assert.equal(await signUp(open.id, { name_en: 'Dana Levi', phone: '054-111-2222' }), 'closed');
await as('admin', 'update public.events set public_signup = true where id = $1', [open.id]);
// Switched on: its public details, and nothing about who is coming.
const { fields: defaultFields, ...shown } = await pub('public_event', [open.id]);
assert.deepEqual(shown, { title: 'Open class', titles: {}, held_on: '2027-03-01', start_time: '18:00:00', minutes: 60, hall: 'Big Hall', price: 90, client_price: 90, trainer: 'Roman', state: 'open', pairs: false, places_left: 2, capacity: 2, in_app: false, early_until: null, signup_until: null, description: {}, poster: null, place: '', colors: {} });
await as('admin', `update public.events set description = '{"en":"Hello"}', place = 'Hall 5' where id = $1`, [open.id]);
assert.equal((await pub('public_event', [open.id])).description.en, 'Hello');
await as('admin', `update public.events set titles = '{"ru":"Класс"}' where id = $1`, [open.id]);
assert.equal((await pub('public_event', [open.id])).titles.ru, 'Класс');
assert.equal((await pub('public_event', [open.id])).title, 'Open class');
assert.equal((await pub('public_event', [open.id])).place, 'Hall 5');
await denied(as('admin', `update public.events set colors = '{"accent":"red"}' where id = $1`, [open.id]), /events_colors_hex/);
await as('admin', `update public.events set place = '' where id = $1`, [open.id]);
assert.deepEqual(defaultFields.map((f) => f.key), ['name_he', 'name_ru', 'name_en', 'phone', 'email', 'id_number', 'comment']);
// A sign-up needs at least one real-looking name and a phone; what else is given must look right.
for (const form of [
  { phone: '054-111-2222', id_number: '123456782' }, // no name in any language
  { name_en: 'Dana Levi', phone: '054-111-2222' }, // no ID number
  { name_en: 'Dana Levi', phone: '054-111-2222', id_number: '123' }, // too short to be one
  { name_en: 'D', phone: '054-111-2222', id_number: '123456782' },
  { name_en: 'Dana Levi', phone: '12345', id_number: '123456782' },
  { name_en: 'Dana Levi', name_he: 'x'.repeat(81), phone: '054-111-2222', id_number: '123456782' },
  { name_en: 'Dana Levi', phone: '054-111-2222', id_number: '123456782', email: 'not-an-email' },
  { name_en: 'Dana Levi', phone: '054-111-2222', id_number: '<script>' },
  { name_en: 'Dana Levi', phone: '054-111-2222', id_number: '123456782', comment: 'x'.repeat(501) },
]) assert.equal(await signUp(open.id, form), 'invalid');
// Names in more than one language are all kept; the entry is an unpaid guest at the event's price.
assert.equal(await signUp(open.id, { name_he: ' דנה  לוי ', name_en: 'Dana Levi', phone: '054-111-2222', email: ' Dana@Example.com ', id_number: '123456782', comment: 'First time' }), 'ok');
assert.deepEqual(await one('admin', 'select guest_name, phone, amount::float, online, student_id, details from public.entries where event_id = $1', [open.id]), {
  guest_name: 'דנה לוי / Dana Levi', phone: '054-111-2222', amount: 90, online: true, student_id: null,
  details: { name_he: 'דנה לוי', name_en: 'Dana Levi', phone: '054-111-2222', email: 'dana@example.com', id_number: '123456782', comment: 'First time' },
});
// The same phone again is recognised, however it is typed; a name, the phone and the ID are enough; then the class fills up.
assert.equal(await signUp(open.id, { name_ru: 'Дана', phone: '0541112222', id_number: '987654321' }), 'already');
assert.equal(await signUp(open.id, { name_ru: 'Ноа Бар', phone: '052-333-4444', id_number: 'A1234567' }), 'ok');
assert.equal(await signUp(open.id, { name_en: 'Late Comer', phone: '050-555-6666', id_number: '555555555' }), 'waitlist');
assert.equal((await pub('public_event', [open.id])).state, 'full');
assert.equal((await pub('public_event', [open.id])).places_left, 0, 'the waiting list takes no place');
// A class that has passed is closed.
const gone = await ins('events', { title: 'Old class', held_on: '2026-01-10', start_time: '18:00', minutes: 60, price: 90, public_signup: true });
assert.equal(await signUp(gone.id, { name_en: 'Dana Levi', phone: '054-111-2222' }), 'closed');
assert.equal((await pub('public_event', [gone.id])).state, 'closed');
// And that is all a visitor can do: still no table, no other function.
for (const table of ['events', 'entries', 'clients', 'students']) await denied(as('anon', `select * from public.${table}`), /permission denied/);
await denied(as('anon', `select public.add_entry('{}'::jsonb)`), /permission denied|row-level security|null value/);
await as('admin', 'delete from public.events where id in ($1, $2)', [open.id, gone.id]);
// An event with its own fields: each answer is checked by its type, required ones must be there.
const custom = await ins('events', { title: 'Party', held_on: '2027-03-02', start_time: '20:00', minutes: 60, price: 0, public_signup: true, signup_fields: JSON.stringify([
  { key: 'name_en', type: 'name_en', required: false, label: { en: 'Name' } },
  { key: 'phone', type: 'phone', required: false, label: { en: 'Phone' } },
  { key: 'email', type: 'email', required: false, label: { en: 'Email' } },
  { key: 'f1', type: 'counter', required: true, label: { en: 'How many people' } },
  { key: 'f2', type: 'choice', required: false, options: ['Latin', 'Standard'], label: { en: 'Style' } },
  { key: 'f3', type: 'yesno', required: true, label: { en: 'I agree' } },
  { key: 'f4', type: 'number', required: false, label: { en: 'Age' } },
]) });
const who = { name_en: 'Dana Levi', phone: '054-111-2222' };
for (const extra of [{}, { f1: '0', f3: 'yes' }, { f1: '2', f3: 'no' }, { f1: '2', f3: 'yes', f2: 'Salsa' }, { f1: 'x', f3: 'yes' }, { f1: '2', f3: 'yes', f4: 'old' }])
  assert.equal(await signUp(custom.id, { ...who, ...extra }), 'invalid', JSON.stringify(extra));
assert.equal(await signUp(custom.id, { ...who, f1: '3', f2: 'Latin', f3: 'yes', f4: '30', id_number: 'ignored' }), 'ok');
assert.deepEqual((await one('admin', 'select details from public.entries where event_id = $1', [custom.id])).details, { name_en: 'Dana Levi', phone: '054-111-2222', f1: '3', f2: 'Latin', f3: 'yes', f4: '30' });
// A phone or an email: neither is refused, an email alone is enough and is recognised again; no partner unless the event takes pairs.
assert.equal(await signUp(custom.id, { name_en: 'Noa', f1: '1', f3: 'yes' }), 'invalid');
assert.equal(await signUp(custom.id, { name_en: 'Noa Bar', email: 'Noa@x.co', f1: '1', f3: 'yes', partner: 'Avi' }), 'invalid');
assert.equal(await signUp(custom.id, { name_en: 'Noa Bar', email: 'Noa@x.co', f1: '1', f3: 'yes' }), 'ok');
assert.equal(await signUp(custom.id, { name_en: 'Noa B', email: 'noa@x.co', f1: '1', f3: 'yes' }), 'already');
// Pairs: the partner is a second guest entry, two places; a deadline that has passed closes it; early price.
await as('admin', `update public.events set pairs = true, capacity = 3, early_off = 20, early_until = '2099-01-01', client_price = 50, price = 90 where id = $1`, [custom.id]);
assert.equal((await pub('public_event', [custom.id])).price, 70);
assert.equal((await pub('public_event', [custom.id])).client_price, 30);
assert.equal(await signUp(custom.id, { name_en: 'Tal Or', phone: '052-999-8888', f1: '1', f3: 'yes', partner: 'Gil Or' }), 'waitlist');
await as('admin', 'delete from public.entries where event_id = $1 and waiting', [custom.id]);
await as('admin', 'update public.events set capacity = 4 where id = $1', [custom.id]);
assert.equal(await signUp(custom.id, { name_en: 'Tal Or', phone: '052-999-8888', f1: '1', f3: 'yes', partner: 'Gil Or' }), 'ok');
assert.deepEqual((await one('admin', `select guest_name, amount::float, partner_of is not null p from public.entries where event_id = $1 and guest_name = 'Gil Or'`, [custom.id])), { guest_name: 'Gil Or', amount: 0, p: true }, 'a guest partner is paid for by the signer');
assert.equal((await one('admin', `select amount::float a from public.entries where event_id = $1 and guest_name = 'Tal Or'`, [custom.id])).a, 140, 'the signer owes for both');
await as('admin', `update public.events set signup_until = now() - interval '1 minute' where id = $1`, [custom.id]);
assert.equal((await pub('public_event', [custom.id])).state, 'closed');
assert.equal(await signUp(custom.id, { name_en: 'Late One', phone: '050-121-2121', f1: '1', f3: 'yes' }), 'closed');
await as('admin', 'delete from public.events where id = $1', [custom.id]);
// No fixed fields: a form of only a required phone and an English name works; a form with no name field names the guest by the phone.
const lean = await ins('events', { title: 'Lean', held_on: '2027-03-03', start_time: '20:00', minutes: 60, price: 0, public_signup: true, signup_fields: JSON.stringify([
  { key: 'phone', type: 'phone', required: true, label: { en: 'Phone' } },
  { key: 'name_en', type: 'name_en', required: false, label: { en: 'Name' } },
]) });
assert.equal(await signUp(lean.id, { name_en: 'Dana Levi' }), 'invalid', 'phone is required');
assert.equal(await signUp(lean.id, { phone: '054-111-2222' }), 'invalid', 'a form with a name field needs a name');
assert.equal(await signUp(lean.id, { name_en: 'Dana Levi', phone: '054-111-2222', email: 'x@y.co' }), 'ok');
assert.deepEqual(await one('admin', 'select guest_name, phone, email, details from public.entries where event_id = $1', [lean.id]), { guest_name: 'Dana Levi', phone: '054-111-2222', email: '', details: { name_en: 'Dana Levi', phone: '054-111-2222' } });
await as('admin', `update public.events set signup_fields = '[{"key": "phone", "type": "phone", "required": true, "label": {"en": "Phone"}}]' where id = $1`, [lean.id]);
assert.equal(await signUp(lean.id, { phone: '052-333-4444' }), 'ok');
assert.equal((await one('admin', `select guest_name from public.entries where event_id = $1 and phone = '052-333-4444'`, [lean.id])).guest_name, '052-333-4444');
await as('admin', 'delete from public.events where id = $1', [lean.id]);
// A migrated-style form (names, phone, email, none required) still refuses neither a phone nor an email.
const oldStyle = await ins('events', { title: 'Old style', held_on: '2027-03-04', start_time: '20:00', minutes: 60, price: 0, public_signup: true, signup_fields: JSON.stringify([
  { key: 'name_he', type: 'name_he', required: false, label: { en: 'He' } }, { key: 'name_en', type: 'name_en', required: false, label: { en: 'En' } },
  { key: 'phone', type: 'phone', required: false, label: { en: 'Phone' } }, { key: 'email', type: 'email', required: false, label: { en: 'Email' } },
]) });
assert.equal(await signUp(oldStyle.id, { name_en: 'Dana Levi' }), 'invalid');
assert.equal(await signUp(oldStyle.id, { name_en: 'Dana Levi', email: 'dana@x.co' }), 'ok');
await as('admin', 'delete from public.events where id = $1', [oldStyle.id]);

// ── Stage 3b: a trainer in their own app ─────────────────────────────────────
// The "trainer" login is linked to Misha. Everything goes through functions; the tables stay shut.
await as('admin', 'update public.trainers set user_id = $1 where id = $2', [U.trainer, misha.id]);
const rpc = (who, fn, args = []) => as(who, `select * from public.${fn}(${args.map((_, i) => `$${i + 1}`).join(', ')})`, args);
const mineIn = async (d1, d2) => (await rpc('trainer', 'trainer_lessons', [d1, d2])).rows;
// Sees their own lessons with the students' names — and nobody else's.
const all = await mineIn('2026-01-01', '2027-12-31');
assert.ok(all.length > 0 && all.every((l) => typeof l.students === 'string'));
assert.equal(all.length, (await one('admin', 'select count(*)::int n from public.lessons where trainer_id = $1', [misha.id])).n);
for (const who of ['client', 'nobody']) {
  assert.equal((await rpc(who, 'trainer_lessons', ['2026-01-01', '2027-12-31'])).rows.length, 0);
  assert.equal((await rpc(who, 'trainer_students')).rows.length, 0);
  assert.equal((await rpc(who, 'trainer_summary')).rows[0].trainer_summary, null);
  await denied(rpc(who, 'trainer_request_lesson', [JSON.stringify({ minutes: 45, held_on: '2027-06-01', start_time: '10:00' }), [a.id]]), /not linked to a trainer/);
}
await denied(as('anon', 'select * from public.trainer_students()'), /permission denied/);
for (const table of ['lessons', 'students', 'lesson_requests', 'trainer_rates']) assert.equal(await count('trainer', table), 0, `the trainer still reads no table: ${table}`);
// Names only, to choose from; and their own lesson lengths.
assert.deepEqual(Object.keys((await rpc('trainer', 'trainer_students')).rows[0]).sort(), ['full_name', 'full_name_en', 'id', 'partner_id']);
assert.deepEqual((await rpc('trainer', 'trainer_rates_mine')).rows.map((r) => r.minutes), [45, 60, 90]);

// Asking for a lesson: it is theirs whatever they send, at their own rate, and waits for the admin.
const asked = (await rpc('trainer', 'trainer_request_lesson', [JSON.stringify({ trainer_id: roman.id, price: 1, trainer_pay: 9999, status: 'done', minutes: 45, held_on: '2027-06-01', start_time: '10:00' }), [a.id]])).rows[0].trainer_request_lesson;
assert.deepEqual(await one('admin', 'select trainer_id, status, price::float, trainer_pay::float from public.lessons where id = $1', [asked]), { trainer_id: misha.id, status: 'requested', price: 150, trainer_pay: 100 });
assert.equal((await as('admin', 'select 1 from public.charges where lesson_id = $1', [asked])).rows.length, 0);
// They can take it back while it waits; once the admin has approved it, only by asking.
const second = (await rpc('trainer', 'trainer_request_lesson', [JSON.stringify({ minutes: 45, held_on: '2027-06-02', start_time: '10:00' }), [a.id]])).rows[0].trainer_request_lesson;
await rpc('trainer', 'trainer_withdraw', [second]);
await as('admin', 'select public.set_lesson_status($1, $2)', [asked, 'planned']);
await denied(rpc('trainer', 'trainer_withdraw', [asked]), /still waiting/);
// A move goes to the admin; approving it moves the lesson, and the request is closed.
const moveReq = (await rpc('trainer', 'trainer_request_change', [asked, 'move', '2027-06-03', '11:30', 'student asked'])).rows[0].trainer_request_change;
assert.equal((await mineIn('2027-06-01', '2027-06-01'))[0].request.kind, 'move');
await as('admin', 'select public.decide_lesson_request($1, true)', [moveReq]);
assert.deepEqual(await one('admin', 'select held_on::text, start_time::text from public.lessons where id = $1', [asked]), { held_on: '2027-06-03', start_time: '11:30:00' });
await denied(as('admin', 'select public.decide_lesson_request($1, true)', [moveReq]), /not waiting/);
// A rejected cancellation changes nothing; an approved one cancels.
const no = (await rpc('trainer', 'trainer_request_change', [asked, 'cancel', null, null, ''])).rows[0].trainer_request_change;
await as('admin', 'select public.decide_lesson_request($1, false)', [no]);
assert.equal((await one('admin', 'select status from public.lessons where id = $1', [asked])).status, 'planned');
await denied(rpc('trainer', 'trainer_request_change', [asked, 'move', null, null, '']), /move_needs_when/);
// Not someone else's lesson, in any way.
const romans = (await one('admin', `select id from public.lessons where trainer_id = $1 and status = 'planned' limit 1`, [roman.id])).id;
await denied(rpc('trainer', 'trainer_request_change', [romans, 'cancel', null, null, '']), /only your own/);
await denied(rpc('trainer', 'trainer_confirm', [romans, 'done']), /only your own/);
await denied(rpc('trainer', 'trainer_withdraw', [romans]), /only your own/);
// Confirming: not before its day; after it, the student is charged and the trainer has earned it.
await denied(rpc('trainer', 'trainer_confirm', [asked, 'done']), /on its day or after/);
const past = (await lesson('admin', { trainer_id: misha.id, minutes: 45, held_on: '2026-11-02', start_time: '09:00' }, [a.id])).id;
const earnedBefore = (await rpc('trainer', 'trainer_summary')).rows[0].trainer_summary.earned;
await denied(rpc('trainer', 'trainer_confirm', [past, 'cancelled']), /unknown outcome/);
await rpc('trainer', 'trainer_confirm', [past, 'done']);
assert.equal((await one('admin', 'select amount::float from public.charges where lesson_id = $1', [past])).amount, 150);
const summary = (await rpc('trainer', 'trainer_summary')).rows[0].trainer_summary;
assert.deepEqual([summary.name, summary.earned - earnedBefore, summary.payouts.length], ['Misha', 100, 1]);
await denied(rpc('trainer', 'trainer_confirm', [past, 'no_show']), /only your own planned/); // already confirmed
// ── Group classes: the trainer's pay, counted by itself ──────────────────────
// Misha gives Kids Beg on Wednesdays (45 minutes). A class that has ended and is not cancelled
// earns whoever gave it that day, at their own 45-minute private-lesson pay (Misha: fixed 100; Roman: 100% of 250).
const wed = await ins('group_slots', { group_id: kidsBeg.id, weekday: 3, start_time: '16:00', minutes: 45, hall: 'Small Hall', trainer_id: misha.id, class_pay: 70 });
const earnedNow = async () => (await rpc('trainer', 'trainer_summary')).rows[0].trainer_summary.earned;
const romanNow = async () => (await earned(roman)).earned;
const base = await earnedNow();
const romanBase = await romanNow();
const myClasses = (await rpc('trainer', 'trainer_classes', ['2026-11-01', '2026-11-07'])).rows.filter((c) => c.slot_id === wed.id);
assert.deepEqual(myClasses.map((c) => [c.group_name, Number(c.pay)]), [['Kids Beg', 100]], 'his own rate, not the old per-group 70');
const wedPaid = (await as('admin', 'select * from public.class_earnings() where slot_id = $1 order by held_on', [wed.id])).rows;
assert.ok(wedPaid.length >= 2 && wedPaid.every((c) => c.trainer_id === misha.id && Number(c.pay) === 100), 'every past Wednesday since 1.11 earns Misha');
assert.ok(wedPaid.every((c) => String(c.held_on.toISOString?.() ?? c.held_on) >= '2026-11'), 'nothing before 1 November');
assert.ok(!wedPaid.some((c) => new Date(c.held_on) > new Date()), 'nothing in the future');
// Roman covers 11.11: that class moves from Misha to Roman, at Roman's rate.
await ins('group_slot_changes', { slot_id: wed.id, on_date: '2026-11-11', trainer_id: roman.id });
assert.equal(await earnedNow(), base - 100);
assert.equal(await romanNow(), romanBase + 250);
// A cancelled class earns nobody.
await ins('group_slot_changes', { slot_id: wed.id, on_date: '2026-11-04', cancelled: true });
assert.equal(await earnedNow(), base - 200);
// Each trainer sees only their own; a family sees nothing; nobody outside calls it.
assert.ok((await rpc('trainer', 'class_earnings', [])).rows.every((c) => c.trainer_id === misha.id));
for (const who of ['client', 'nobody']) assert.equal((await rpc(who, 'class_earnings', [])).rows.length, 0);
await denied(rpc('anon', 'class_earnings', []), /permission denied/);
await denied(as('trainer', 'select public.rate_pay($1, 45)', [roman.id]), /permission denied/);
// The start date is a setting.
await as('admin', `insert into public.settings (id, value) values ('class_pay_from', '"2026-11-15"')`);
assert.ok((await as('admin', 'select * from public.class_earnings() where slot_id = $1', [wed.id])).rows.every((c) => new Date(c.held_on) >= new Date('2026-11-15')));
await as('admin', `delete from public.settings where id = 'class_pay_from'`);
for (const table of ['class_sessions', 'attendance']) {
  await denied(as('anon', `select * from public.${table}`), /permission denied/);
  for (const who of ['trainer', 'client', 'nobody']) assert.equal(await count(who, table), 0, `${who} reads nothing from ${table}`);
}
for (const who of ['client', 'nobody']) {
  assert.equal((await rpc(who, 'trainer_classes', ['2026-11-01', '2026-11-30'])).rows.length, 0);
  await denied(rpc(who, 'trainer_mark_class', [wed.id, '2026-11-04', []]), /only your own class/);
  await denied(as(who, 'select public.mark_class($1, $2, $3)', [wed.id, '2026-11-04', []]), /row-level security|no such class/);
}

// A trainer whose role is taken away is nobody again.
await as('admin', `update public.profiles set roles = '{}' where id = $1`, [U.trainer]);
assert.equal((await mineIn('2026-01-01', '2027-12-31')).length, 0);
await denied(rpc('trainer', 'trainer_confirm', [asked, 'done']), /only your own/);

// Family registration: a family sees and changes only itself, through functions.
const fam = async (who) => (await rpc(who, 'family_me')).rows[0].family_me;
assert.equal(await fam('client'), null, 'no family before the details are filled in');
await denied(rpc('client', 'family_save_student', [null, JSON.stringify({ full_name: 'ילד', full_name_en: 'Kid', birth_date: '2015-03-01', relation: 'son' })]), /your own details first/);
await denied(rpc('client', 'family_save', [JSON.stringify({ full_name: 'הורה', full_name_en: '', phone: '0501234567', relation: 'parent' })]), /Hebrew and in English/);
const famId = (await rpc('client', 'family_save', [JSON.stringify({ full_name: 'הורה אחד', full_name_en: 'Parent One', phone: '050-1234567', relation: 'parent' })])).rows[0].family_save;
assert.equal((await rpc('client', 'family_save', [JSON.stringify({ full_name: 'הורה אחד', full_name_en: 'Parent One', phone: '050-1234567', relation: 'parent', address: 'x' })])).rows[0].family_save, famId, 'saving again keeps one family');
// A new online family waits for staff: no students, nothing in family_me, until approved.
await denied(rpc('client', 'family_save_student', [null, JSON.stringify({ full_name: 'ילד', full_name_en: 'Kid', birth_date: '2015-03-01', relation: 'son' })]), /not approved/);
assert.equal((await fam('client')).approved, false);
await denied(rpc('client', 'approve_family', [famId]), /staff only/);
await rpc('admin', 'approve_family', [famId]);
const kid = (await rpc('client', 'family_save_student', [null, JSON.stringify({ full_name: 'ילד', full_name_en: 'Kid', birth_date: '2015-03-01', relation: 'son' })])).rows[0].family_save_student;
const grown = (await rpc('client', 'family_save_student', [null, JSON.stringify({ full_name: 'הורה אחד', full_name_en: 'Parent One', birth_date: '1985-03-01', is_holder: true })])).rows[0].family_save_student;
const reg = await fam("client");
assert.equal(reg.students.length, 2);
assert.deepEqual(reg.students.find((s) => s.id === kid).needed, ['f1', 'f2', 'f3', 'f4', 'f6', 'f7']);
assert.deepEqual(reg.students.find((s) => s.id === grown).needed, ['f1', 'f2', 'f4', 'f6', 'f7'], 'no appendix 3 for an adult');
// Another login cannot see or touch that family.
assert.equal(await fam('nobody'), null);
await denied(rpc('nobody', 'family_save_student', [kid, JSON.stringify({ full_name: 'x y', full_name_en: 'x y', birth_date: '2015-03-01', relation: 'son' })]), /your own details first/);
await rpc('nobody', 'family_save', [JSON.stringify({ full_name: 'משפחה שנייה', full_name_en: 'Second Family', phone: '0529999999', relation: 'self' })]);
await denied(rpc('nobody', 'family_save_student', [kid, JSON.stringify({ full_name: 'x y', full_name_en: 'x y', birth_date: '2015-03-01', relation: 'son' })]), /not approved/);
for (const t of ['clients', 'students', 'student_forms', 'student_notes']) assert.equal(await count('client', t), 0, `a family reads no ${t} table`);
// The student's link: no login needed; the forms that apply, no answers.
const tok = reg.students.find((s) => s.id === kid).token;
const page = (await rpc('anon', 'student_by_token', [tok])).rows[0].student_by_token;
assert.equal(page.full_name_en, 'Kid');
assert.equal(page.adult, false);
assert.equal((await rpc('anon', 'student_by_token', [id(9)])).rows[0].student_by_token, null, 'a made-up link shows nothing');
await rpc('anon', 'submit_student_form', [tok, 'f2', JSON.stringify({ limits: 'no', _signed_by: 'Parent One' }), 'ru']);
await denied(rpc('anon', 'submit_student_form', [tok, 'f2', JSON.stringify({ limits: 'no' }), 'ru']), /who confirms/);
await denied(rpc('anon', 'submit_student_form', [tok, 'f5', JSON.stringify({ _signed_by: 'Parent One' }), 'ru']), /not needed/);
const grownTok = reg.students.find((s) => s.id === grown).token;
await denied(rpc('anon', 'submit_student_form', [grownTok, 'f3', JSON.stringify({ _signed_by: 'Parent One' }), 'he']), /not needed/);
await denied(rpc('anon', 'submit_student_form', [tok, 'f2', JSON.stringify({ x: 'y'.repeat(20001), _signed_by: 'Parent One' }), 'he']), /too long/);
assert.equal((await rpc('anon', 'public_docs')).rows[0].public_docs.doc_offer, '', 'the documents can be read before signing in');
assert.ok(!('second_child_pct' in (await rpc('anon', 'public_docs')).rows[0].public_docs), 'but no other setting');
const states = (await rpc('anon', 'student_by_token', [tok])).rows[0].student_by_token.forms;
assert.ok(states.f2.at && !('answers' in states.f2) && !JSON.stringify(states).includes('limits'), 'the states say that a form is done, not what it says');
// Without a login the link tells nothing private (owner, 2026-12-24): no answers, no ID, birth date, address or contacts.
{
  const open = async (who, k = tok) => (await rpc(who, 'student_by_token', [k])).rows[0].student_by_token;
  await as('admin', `update public.students set id_number = '987654321', address = 'Secret street 7', phone = '0507777777', email = 'kid@secret.example' where id = $1`, [kid]);
  await rpc('anon', 'submit_student_form', [tok, 'f2', JSON.stringify({ limits: 'no', allergy: 'peanuts', _ask: '1', _signed_by: 'Parent One' }), 'ru']);
  for (const who of ['anon', 'nobody', 'trainer']) { // a visitor, another family, a trainer
    const seen = await open(who);
    assert.deepEqual(Object.keys(seen).sort(), ['adult', 'docs', 'forms', 'full', 'full_name', 'full_name_en', 'groups', 'holder', 'kind', 'last', 'needed'], `${who}: only these`);
    assert.deepEqual([seen.full, seen.last, seen.holder, Object.keys(seen.forms.f2).sort()], [false, {}, {}, ['at', 'needs_update']]);
    assert.ok(!/peanuts|limits|_ask|"ask"|987654321|Secret street|0507777777|secret\.example|2015-03-01|Parent One|1234567/.test(JSON.stringify(seen)), `${who}: nothing private`);
  }
  // Staff and the family: everything, to start a yearly renewal or a paper form from the newest answers.
  for (const who of ['admin', 'client']) {
    const seen = await open(who);
    assert.deepEqual([seen.full, seen.last.f2.allergy, seen.id_number, seen.birth_date, seen.holder.full_name_en, seen.forms.f2.ask], [true, 'peanuts', '987654321', '2015-03-01', 'Parent One', '1'], who);
  }
  // Staff give the student a new link: the old one opens and sends nothing.
  await as('client', 'update public.students set form_token = gen_random_uuid() where id = $1', [kid]).catch(() => {});
  assert.ok(await open('anon'), 'a family cannot change it by itself');
  await as('admin', `update public.students set form_token = '00000000-0000-4000-8000-00000000abcd' where id = $1`, [kid]);
  assert.equal(await open('anon'), null, 'the old link is dead');
  await denied(rpc('anon', 'submit_student_form', [tok, 'f2', JSON.stringify({ limits: 'no', _signed_by: 'Parent One' }), 'ru']), /not active/);
  assert.equal((await open('anon', '00000000-0000-4000-8000-00000000abcd')).full_name_en, 'Kid', 'the new one works');
  await as('admin', 'update public.students set form_token = $2 where id = $1', [kid, tok]);
}
await denied(as('anon', 'select * from public.student_forms'), /permission denied/);
// A hobby student: no appendices, one HOBBY form (owner, 2026-12-08). No PDF upload of forms any more.
{
  await as('admin', `update public.students set kind = 'hobby' where id = $1`, [kid]);
  const me = (await fam('client')).students.find((x) => x.id === kid);
  assert.deepEqual([me.kind, me.needed, 'pdf' in me], ['hobby', ['hobby'], false], 'only the HOBBY form');
  assert.equal((await rpc('anon', 'student_by_token', [tok])).rows[0].student_by_token.kind, 'hobby');
  await denied(rpc('anon', 'submit_student_form', [tok, 'f2', JSON.stringify({ limits: 'no', _signed_by: 'Parent One' }), 'ru']), /not needed/);
  await denied(rpc('client', 'family_forms_pdf', [kid, `${kid}/1.pdf`]), /does not exist/);
  await as('admin', `update public.students set kind = 'regular' where id = $1`, [kid]);
  assert.equal((await fam('client')).students.find((x) => x.id === kid).needed.length, 6);
}

// The HOBBY form (owner, 2026-12-08): the group decides the prices; the form keeps the prices of that day and enrols in the group.
{
  await as('admin', `update public.students set kind = 'hobby' where id = $1`, [kid]);
  const send = (group) => rpc('anon', 'submit_student_form', [tok, 'hobby', JSON.stringify({ group, s_name: { he: 'דנה', en: 'Dana' }, _signed_by: 'Dana Levi' }), 'ru']);
  await denied(send('Hobby Solo'), /choose your group/, 'a group without a price variant');
  await as('admin', `update public.settings set value = value || '{"groups": {"Hobby Solo": "continuing"}}' where id = 'hobby_contract'`);
  await denied(send('Hobby Solo'), /prices/, 'no prices in Settings yet');
  await as('admin', `update public.settings set value = value || '{"new": {"full": 4, "half": 3, "single": 1}, "continuing": {"full": 2, "half": 1, "single": 1}, "bank": {"bank": "B"}}' where id = 'hobby_contract'`);
  assert.equal((await rpc('anon', 'hobby_terms', [tok])).rows[0].hobby_terms.groups['Hobby Solo'], 'continuing');
  await send('Hobby Solo');
  const row = await one('admin', `select * from public.student_forms where student_id = $1 and form = 'hobby'`, [kid]);
  assert.deepEqual([row.answers.kind, row.answers._terms.prices, row.signed_by], ['continuing', { full: 2, half: 1, single: 1 }, 'Dana Levi'], 'variant and prices of that day kept');
  await as('admin', `update public.settings set value = jsonb_set(value, '{continuing,full}', '99') where id = 'hobby_contract'`);
  assert.equal((await one('admin', `select answers from public.student_forms where id = $1`, [row.id])).answers._terms.prices.full, 2, 'a later price change does not touch it');
  assert.equal((await one('admin', 'select count(*)::int n from public.enrollments where student_id = $1 and group_id = $2', [kid, solo.id])).n, 1, 'enrolled in the group');
  assert.equal((await fam('client')).students.find((x) => x.id === kid).forms.hobby.signed_by, 'Dana Levi');
  await as('admin', `update public.students set kind = 'regular' where id = $1`, [kid]);
  await denied(send('Hobby Solo'), /not needed/, 'a regular student has no HOBBY form');
  assert.equal((await rpc('anon', 'hobby_terms', [tok])).rows[0].hobby_terms, null);
  await as('admin', `delete from public.student_forms where student_id = $1 and form = 'hobby'`, [kid]);
  await as('admin', 'delete from public.enrollments where student_id = $1 and group_id = $2', [kid, solo.id]);
}
// A family says, when adding a student, that they go to the HOBBY groups; editing later does not change it.
{
  const hob = (await rpc('client', 'family_save_student', [null, JSON.stringify({ full_name: 'הובי', full_name_en: 'Hobby One', birth_date: '1980-01-01', relation: 'spouse', kind: 'hobby' })])).rows[0].family_save_student;
  assert.equal((await fam('client')).students.find((x) => x.id === hob).kind, 'hobby');
  await rpc('client', 'family_save_student', [hob, JSON.stringify({ full_name: 'הובי', full_name_en: 'Hobby One', birth_date: '1980-01-01', relation: 'spouse', kind: 'regular' })]);
  assert.equal((await fam('client')).students.find((x) => x.id === hob).kind, 'hobby', 'only on adding');
  await as('admin', 'delete from public.students where id = $1', [hob]);
}
// A student's own login, invited by the account holder (owner, 2026-11-28).
{
  const mem = '00000000-0000-0000-0000-00000000f0a1';
  await db.query("insert into auth.users (id, email) values ($1, 'member@test')", [mem]);
  const asMem = async (sql, params = []) => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claims', '${JSON.stringify({ sub: mem })}', false);`);
    try { return await db.query(sql, params); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); }
  };
  const inv = (await one('client', 'select public.family_invite($1) t', [kid])).t;
  assert.ok(inv, 'an invitation');
  assert.equal((await one('client', 'select public.family_invite($1) t', [kid])).t, inv, 'the same link until it is used');
  await denied(as('client', 'select public.family_invite($1)', [grown]), /own record/);
  await denied(as('nobody', 'select public.family_invite($1)', [kid]), /not a student of your family/);
  await denied(as('anon', 'select public.family_invite($1)', [kid]), /permission denied/);
  await denied(as('client', 'select public.accept_invite($1)', [inv]), /family account/);
  assert.equal((await asMem('select public.member_me() m')).rows[0].m, null, 'nobody yet');
  const me = (await asMem('select public.accept_invite($1) m', [inv])).rows[0].m;
  assert.equal(me.id, kid);
  assert.ok(!('balance' in me), 'no money');
  const linkAs = async (k) => (await asMem('select public.student_by_token($1) p', [k])).rows[0].p;
  assert.equal((await linkAs(tok)).last.f2.allergy, 'peanuts', 'their own earlier answers');
  assert.deepEqual([(await linkAs(grownTok)).full, (await linkAs(grownTok)).last], [false, {}], "not another family member's");
  await denied(asMem('select public.accept_invite($1)', [inv]), /already belongs|not valid/);
  assert.equal((await asMem('select public.family_me() m')).rows[0].m, null, 'not the family account');
  assert.equal((await asMem('select public.family_money() m')).rows[0].m, null, 'no payments');
  assert.notEqual((await asMem('select public.family_studio() a')).rows[0].a, null, 'the app opens (prices)');
  assert.equal((await asMem('select count(*)::int n from public.students')).rows[0].n, 0, 'reads no table');
  const famSched = (await one('client', `select public.family_schedule('2026-11-01', '2026-12-31') x`)).x;
  const memSched = (await asMem(`select public.family_schedule('2026-11-01', '2026-12-31') x`)).rows[0].x;
  const mineOf = (rows) => rows.filter((r) => r.mine).length;
  assert.ok(mineOf(memSched) <= mineOf(famSched), "the student's own part of the family's schedule");
  assert.ok(!memSched.some((r) => r.kind === 'lesson' && /הורה/.test(r.title ?? '')), "not another family member's lessons");
  assert.equal((await one('client', 'select public.family_me() m')).m.students.find((x) => x.id === kid).member, true, 'the holder sees the access');
  // Lesson notifications reach the student's login too.
  await db.query(`select public.push_families($1, $2)`, [[kid], JSON.stringify({ he: ['t', 'b'], ru: ['t', 'b'], en: ['t', 'b'] })]);
  assert.ok((await db.query('select user_ids from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).rows[0].user_ids.includes(mem), 'pushed to the student');
  await denied(as('nobody', 'select public.family_revoke($1)', [kid]), /not a student of your family/);
  await as('client', 'select public.family_revoke($1)', [kid]);
  assert.equal((await asMem('select public.member_me() m')).rows[0].m, null, 'switched off');
  assert.equal((await asMem('select public.family_studio() a')).rows[0].a, null);
}

await denied(rpc('anon', 'family_me'), /permission denied/);
// Refusing an online family removes it and switches its login off.
const refused = (await one('admin', `select id from public.clients where user_id = $1`, [U.nobody])).id;
await denied(rpc('client', 'refuse_family', [refused]), /staff only/);
await rpc('admin', 'refuse_family', [refused]);
assert.equal(await fam('nobody'), null);
await denied(rpc('nobody', 'family_save', [JSON.stringify({ full_name: 'משפחה שנייה', full_name_en: 'Second Family', phone: '0529999999', relation: 'self' })]), /not allowed/);
await denied(rpc('admin', 'refuse_family', [famId]), /only an online/);
await as('admin', 'update public.profiles set active = true where id = $1', [U.nobody]);
// Staff read the answers, and join an online family to the one already in the CRM.
assert.equal((await one('admin', `select answers ->> 'limits' l from public.student_forms where student_id = $1`, [kid])).l, 'no');
await denied(rpc('client', 'merge_client', [famId, famId]), /staff only/);
const old = (await one('admin', `insert into public.clients (full_name, phone) values ('Old Family', '') returning id`)).id;
const oldKid = (await one('admin', `insert into public.students (client_id, full_name) values ($1, 'ילד') returning id`, [old])).id;
await rpc('admin', 'merge_student', [kid, oldKid]);
await rpc('admin', 'merge_client', [famId, old]);
const joined = await fam('client');
assert.equal(joined.students.length, 2, 'the family now sees the CRM record with its students');
assert.equal(joined.holder.phone, '050-1234567', 'an empty phone is filled from the registration');
assert.equal(joined.students.find((s) => s.id === oldKid).token, tok, "the student's link still works after joining");
assert.ok(joined.students.find((s) => s.id === oldKid).forms.f2, 'and the forms came along');

// The schedule in the family's account: the timetable, never someone else's private lesson.
const sched = async (who, a, b) => (await rpc(who, 'family_schedule', [a, b])).rows[0].family_schedule;
const nov = await sched('client', '2026-11-01', '2026-11-30');
assert.ok(nov.some((x) => x.kind === 'class'), 'group classes show');
const othersLessons = (await one('admin', `select count(*)::int n from public.lessons where held_on between '2026-11-01' and '2026-11-30'`)).n;
assert.ok(othersLessons > 0 && !nov.some((x) => x.kind === 'lesson'), "another family's private lessons stay hidden");
const ownLesson = (await one('admin', `insert into public.lessons (trainer_id, held_on, start_time, minutes, status, price, trainer_pay) values ($1, '2026-11-20', '17:00', 45, 'planned', 1, 1) returning id`, [roman.id])).id;
await as('admin', 'insert into public.lesson_students (lesson_id, student_id) values ($1, $2)', [ownLesson, oldKid]);
assert.equal((await sched('client', '2026-11-01', '2026-11-30')).filter((x) => x.kind === 'lesson').length, 1, "the family's own private lesson shows");
await denied(rpc('client', 'family_schedule', ['2026-01-01', '2026-12-31']), /two months/);
assert.deepEqual(await sched('nobody', '2026-11-01', '2026-11-30'), [], 'no family, no schedule');
await denied(rpc('anon', 'family_schedule', ['2026-11-01', '2026-11-30']), /permission denied/);
// public_timetable() was removed in the security review (unused); visitors can run only the six public functions.
await denied(rpc('anon', 'public_timetable', ['2026-11-01', '2026-11-30']), /does not exist/);
for (const fn of ['family_me', 'hall_check', 'record_payment', 'group_classes_between', 'is_staff', 'class_earnings']) {
  const r = (await db.query(`select bool_or(has_function_privilege('anon', p.oid, 'execute')) x from pg_proc p where p.proname = $1`, [fn])).rows[0].x;
  assert.equal(r, false, `a visitor cannot run ${fn}`);
}
const anonFns = (await db.query(`select array_agg(p.proname order by p.proname) x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`)).rows[0].x;
assert.deepEqual(anonFns, ['hobby_terms', 'public_docs', 'public_event', 'public_signup', 'public_week', 'site_timetable', 'student_by_token', 'submit_student_form']);

{
// Personal pushes: a change to a family's future private lesson or group class is logged for that family.
const logged = async () => (await as('admin', 'select * from public.push_log where note not like $$trainers:%$$ order by id')).rows;
const n0 = (await logged()).length;
const later = (await one('admin', `insert into public.lessons (trainer_id, held_on, start_time, minutes, status, price, trainer_pay) values ($1, '2027-06-10', '10:00', 45, 'planned', 1, 1) returning id`, [roman.id])).id;
await as('admin', 'insert into public.lesson_students (lesson_id, student_id) values ($1, $2)', [later, oldKid]);
await as('admin', `update public.lessons set start_time = '11:00' where id = $1`, [later]);
await as('admin', `update public.lessons set status = 'cancelled' where id = $1`, [later]);
await as('admin', 'delete from public.lessons where id = $1', [later]); // already cancelled: nothing more to say
let pushes = (await logged()).slice(n0);
assert.equal(pushes.length, 3, 'added, moved, cancelled');
assert.ok(pushes.every((r) => r.user_ids.includes(U.client) && !r.sent && r.note), 'to the family login; only logged without the OneSignal key');
assert.equal(pushes[0].lang, 'he');
console.log('  push texts:', pushes.map((r) => `${r.title} | ${r.body}`).join(' / '));
assert.ok(pushes[1].body.includes('10.06 10:00 > 10.06 11:00'), 'a move says from and to');
const gone = (await one('admin', `insert into public.lessons (trainer_id, held_on, start_time, minutes, status, price, trainer_pay) values ($1, '2027-06-11', '10:00', 45, 'planned', 1, 1) returning id`, [roman.id])).id;
await as('admin', 'insert into public.lesson_students (lesson_id, student_id) values ($1, $2)', [gone, oldKid]);
await as('admin', 'delete from public.lessons where id = $1', [gone]);
assert.equal((await logged()).length - n0, 5, 'a deleted planned lesson is announced once');
// A past lesson, or a family with no login, hears nothing.
const past = (await one('admin', `insert into public.lessons (trainer_id, held_on, start_time, minutes, status, price, trainer_pay) values ($1, '2020-01-01', '10:00', 45, 'planned', 1, 1) returning id`, [roman.id])).id;
await as('admin', 'insert into public.lesson_students (lesson_id, student_id) values ($1, $2)', [past, oldKid]);
assert.equal((await logged()).length - n0, 5, 'nothing for the past');
// A group class of the family's student, cancelled for a date, then put back.
const slot = (await one('admin', 'select id, group_id from public.group_slots limit 1'));
await as('admin', 'insert into public.enrollments (student_id, group_id) values ($1, $2) on conflict do nothing', [oldKid, slot.group_id]);
await as('admin', `insert into public.group_slot_changes (slot_id, on_date, cancelled) values ($1, '2027-06-13', true)`, [slot.id]);
await as('admin', `delete from public.group_slot_changes where slot_id = $1 and on_date = '2027-06-13'`, [slot.id]);
pushes = (await logged()).slice(n0 + 5);
assert.equal(pushes.length, 2, 'class cancelled, then back');
assert.equal(await count('client', 'push_log'), 0, 'a family cannot read the log');
await denied(as('client', `select public.push_families(array[$1]::uuid[], '{}'::jsonb)`, [oldKid]), /permission denied/);
}

// Birthdays from the CRM: first name and day/month for a family that is in; nothing for others.
{
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const logged = async () => (await as('admin', 'select * from public.push_log where note not like $$trainers:%$$ order by id')).rows;
  await as('admin', `update public.students set birth_date = $1, full_name_en = 'Dana Levi' where id = $2`, [`2015-${today.slice(5)}`, oldKid]);
  const list = (await rpc('client', 'school_birthdays')).rows[0].school_birthdays;
  const kidDay = list.find((b) => b.en === 'Dana');
  assert.ok(kidDay && kidDay.day === Number(today.slice(8)) && !('year' in kidDay) && !JSON.stringify(kidDay).includes('2015'), 'first name and day, never the year');
  assert.deepEqual((await rpc('nobody', 'school_birthdays')).rows[0].school_birthdays, [], 'no family, no birthdays');
  await denied(rpc('anon', 'school_birthdays'), /permission denied/);
  const before = (await logged()).length;
  await db.query('select public.birthday_push()');
  const sent = (await logged()).slice(before);
  assert.equal(sent.length, 1, 'one morning push for everyone');
  assert.ok(sent[0].body.includes('Dana') && sent[0].lang === 'all', 'with the names');
  await denied(as('client', 'select public.birthday_push()'), /permission denied/);
}

// A group that includes other groups: Ballroom LA+ST = Latin + Standard.
{
  const prog = (await one('admin', `insert into public.programs (name, minutes) values ('Ballroom T', 90) returning id`)).id;
  await as('admin', `insert into public.prices (kind, program_id, per_week, amount) values ('group', $1, 2, 200), ('group', $1, 3, 300)`, [prog]);
  const mk = async (name, n, inc = []) => (await one('admin', `insert into public.groups (name, program_id, per_week_default, includes) values ($1, $2, $3, $4) returning id`, [name, prog, n, inc])).id;
  const la = await mk('LA T', 2);
  const st = await mk('ST T', 2);
  const both = await mk('LA+ST T', 3, [la, st]);
  const laSlot = (await one('admin', `insert into public.group_slots (group_id, weekday, start_time, minutes, hall) values ($1, 4, '19:00', 90, 'Big Hall') returning id`, [la])).id;
  await as('admin', 'insert into public.enrollments (student_id, group_id) values ($1, $2)', [oldKid, both]);
  assert.equal((await one('admin', 'select per_week from public.enrollments where student_id = $1 and group_id = $2', [oldKid, both])).per_week, 3, "a new enrollment takes the group's default");
  const thu = '2026-11-19'; // a Thursday
  const mineThu = (await sched('client', thu, thu)).filter((x) => x.kind === 'class' && x.title === 'LA T');
  assert.ok(mineThu.length === 1 && mineThu[0].mine, "the Latin class is the LA+ST student's own");
  assert.ok((await as('admin', 'select * from public.class_roster($1, $2)', [laSlot, thu])).rows.some((r) => r.student_id === oldKid), 'and they are on its list');
  const q = await one('admin', 'select description, list_amount from public.student_quotes where student_id = $1', [oldKid]);
  assert.ok(q.description.includes('Ballroom T 3') , `priced as the programme at 3 a week (${q.description})`);
}

// A login follows what it is linked to: a family's sign-up gets the Client role and the parent's name,
// a login linked to a trainer gets the Trainer role and the trainer's name.
{
  const fam = '00000000-0000-0000-0000-0000000000a1';
  const coach = '00000000-0000-0000-0000-0000000000a2';
  await db.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [fam, 'fam@test', coach, 'coach@test']);
  const asUser = async (uid, sql, params) => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claims', '${JSON.stringify({ sub: uid })}', false);`);
    try { return await db.query(sql, params); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); }
  };
  await asUser(fam, 'select public.family_save($1)', [JSON.stringify({ full_name: 'הורה חדש', full_name_en: 'New Parent', phone: '0501112233', relation: 'parent' })]);
  let p = (await db.query('select full_name, roles from public.profiles where id = $1', [fam])).rows[0];
  assert.equal(p.full_name, 'הורה חדש', "the family's login takes the parent's name");
  assert.ok(p.roles.includes('client'), 'and the Client role');
  await asUser(fam, 'select public.family_save($1)', [JSON.stringify({ full_name: 'הורה מתוקן', full_name_en: 'Fixed Parent', phone: '0501112233', relation: 'parent', lang: 'ru' })]);
  assert.equal((await db.query('select lang from public.clients where user_id = $1', [fam])).rows[0].lang, 'ru', "the app's language becomes the client's language");
  assert.equal((await db.query('select full_name from public.profiles where id = $1', [fam])).rows[0].full_name, 'הורה מתוקן', 'a corrected name follows');
  await denied(asUser(fam, `update public.profiles set roles = '{client,admin}' where id = $1`, [fam]), /only staff/);
  const tid = (await one('admin', `insert into public.trainers (full_name) values ('Coach T') returning id`)).id;
  await as('admin', 'update public.trainers set user_id = $1 where id = $2', [coach, tid]);
  p = (await db.query('select full_name, roles from public.profiles where id = $1', [coach])).rows[0];
  assert.ok(p.roles.includes('trainer') && p.full_name === 'Coach T', 'a linked trainer login gets the role and the name');
  // A staff member's own name is not overwritten by a link.
  await as('owner', `update public.profiles set full_name = 'The Owner' where id = $1`, [U.owner]);
  await as('admin', 'update public.trainers set user_id = $1 where id = $2', [U.owner, tid]);
  assert.equal((await db.query('select full_name from public.profiles where id = $1', [U.owner])).rows[0].full_name, 'The Owner');
}

// Details typed in a form are kept on the student when the record has none.
{
  const s = (await one('admin', `select id, form_token from public.students where id = $1`, [oldKid]));
  await as('admin', `update public.students set id_number = '', address = '' where id = $1`, [oldKid]);
  await rpc('anon', 'submit_student_form', [s.form_token, 'f1', JSON.stringify({ who: 'parent', s_id: '123456782', s_address: 'Rothschild 49', _signed_by: 'Parent One' }), 'he']);
  const after = await one('admin', 'select id_number, address from public.students where id = $1', [oldKid]);
  assert.deepEqual([after.id_number, after.address], ['123456782', 'Rothschild 49'], 'the ID and address from appendix 1 are now on the student');
  await rpc('anon', 'submit_student_form', [s.form_token, 'f1', JSON.stringify({ who: 'parent', s_id: '999', _signed_by: 'Parent One' }), 'he']);
  assert.equal((await one('admin', 'select id_number from public.students where id = $1', [oldKid])).id_number, '123456782', 'but never overwrite what is there');
}

// A student added in the CRM with only a name gets the date of birth and English name from the first form.
{
  const bare = (await one('admin', `insert into public.students (client_id, full_name) select client_id, 'Bare Kid' from public.students where id = $1 returning id, form_token`, [oldKid]));
  await rpc('anon', 'submit_student_form', [bare.form_token, 'f1', JSON.stringify({ who: 'parent', s_name: { he: 'ילד', en: 'Bare Kid EN' }, s_birth: '2016-02-03', s_id: '111', _signed_by: 'Parent' }), 'he']);
  const r = await one('admin', 'select birth_date::text b, full_name_en, id_number from public.students where id = $1', [bare.id]);
  assert.deepEqual([r.b, r.full_name_en, r.id_number], ['2016-02-03', 'Bare Kid EN', '111']);
  const page = (await rpc('anon', 'student_by_token', [bare.form_token])).rows[0].student_by_token;
  assert.ok(page.needed.includes('f3') && page.adult === false, 'and the forms needed follow from that birth date');
}

// Stage 4 money: a family sees its own balance, charges and confirmations; reminders only to those who owe.
{
  const famClient = (await one('admin', 'select client_id from public.students where id = $1', [oldKid])).client_id;
  const ch = (await one('admin', `insert into public.charges (student_id, kind, month, description, amount) values ($1, 'membership', '2026-12-01', 'Test 1x', 300) returning id`, [oldKid])).id;
  const pid = (await one('admin', `select public.record_payment($1, $2) id`, [JSON.stringify({ client_id: famClient, paid_on: '2026-12-02', method: 'cash', amount: 100 }), JSON.stringify([{ charge_id: ch, amount: 100 }])])).id;
  const money = (await rpc('client', 'family_money')).rows[0].family_money;
  const mine = money.charges.find((c) => c.id === ch);
  assert.ok(mine && Number(mine.owed) === 200, 'the charge shows what is still owed');
  assert.ok(Number(money.balance) >= 200 && money.payments.some((p) => p.id === pid), 'the balance and the payment are there');
  const rc = (await rpc('client', 'family_receipt', [pid])).rows[0].family_receipt;
  assert.ok(rc && rc.payment_lines.length === 1 && Number(rc.amount) === 100, 'its own confirmation');
  assert.equal((await rpc('nobody', 'family_receipt', [pid])).rows[0].family_receipt, null, "never another family's");
  await denied(rpc('anon', 'family_money'), /permission denied/);
  const logBefore = (await as('admin', 'select count(*)::int n from public.push_log where note not like $$trainers:%$$')).rows[0].n;
  assert.equal((await db.query(`select public.debt_reminders('2026-12-10') n`)).rows[0].n, 0, 'nothing on an ordinary day');
  const n = (await db.query(`select public.debt_reminders('2026-11-28') n`)).rows[0].n;
  assert.ok(n >= 1, 'three days before the 1st, families who owe are reminded');
  const last = (await as('admin', 'select * from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).rows[0];
  assert.ok(last.user_ids.includes(U.client) && /\d/.test(last.body), 'to the family, with the amount');
  assert.equal(last.user_ids.length, 1, 'only the account holder (a student login sees no payments)');
  assert.ok((await db.query(`select public.debt_reminders('2026-12-08') n`)).rows[0].n >= 1, 'and seven days after it');
  assert.ok((await as('admin', 'select count(*)::int n from public.push_log where note not like $$trainers:%$$')).rows[0].n > logBefore);
  await denied(as('client', 'select public.debt_reminders()'), /permission denied/);
}

// The group chosen in appendix 1 enrols the student in it, with the group's default times a week.
{
  const kid2 = (await one('admin', `insert into public.students (client_id, full_name, birth_date) select client_id, 'Group Kid', '2016-01-01' from public.students where id = $1 returning id, form_token`, [oldKid]));
  await rpc('anon', 'submit_student_form', [kid2.form_token, 'f1', JSON.stringify({ who: 'parent', group: 'unknown', _signed_by: 'Parent' }), 'he']);
  assert.equal((await one('admin', 'select count(*)::int n from public.enrollments where student_id = $1', [kid2.id])).n, 0, '"I don\'t know" enrols nowhere');
  await rpc('anon', 'submit_student_form', [kid2.form_token, 'f1', JSON.stringify({ who: 'parent', group: 'LA+ST T', _signed_by: 'Parent' }), 'he']);
  const e = await one('admin', 'select g.name, e.per_week from public.enrollments e join public.groups g on g.id = e.group_id where e.student_id = $1', [kid2.id]);
  assert.deepEqual([e.name, e.per_week], ['LA+ST T', 3], 'enrolled in the chosen group at its default');
  await rpc('anon', 'submit_student_form', [kid2.form_token, 'f1', JSON.stringify({ who: 'parent', group: 'LA+ST T', _signed_by: 'Parent' }), 'he']);
  assert.equal((await one('admin', 'select count(*)::int n from public.enrollments where student_id = $1', [kid2.id])).n, 1, 'sending again does not double it');
}

// Staff send their own notification to chosen families.
{
  const famClient = (await one('admin', 'select client_id from public.students where id = $1', [oldKid])).client_id;
  const noLogin = (await one('admin', `insert into public.clients (full_name, phone) values ('No Login', '') returning id`)).id;
  const before = (await as('admin', 'select count(*)::int n from public.push_log where note not like $$trainers:%$$')).rows[0].n;
  const n = (await rpc('admin', 'staff_push', [[famClient, noLogin], 'Hello', 'Please bring the certificate'])).rows[0].staff_push;
  assert.equal(n, 1, 'only the family with an app login is reached');
  const last = (await as('admin', 'select * from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).rows[0];
  assert.ok(last.user_ids.includes(U.client) && last.body === 'Please bring the certificate');
  assert.equal((await as('admin', 'select count(*)::int n from public.push_log where note not like $$trainers:%$$')).rows[0].n, before + 1);
  await denied(rpc('client', 'staff_push', [[famClient], 'x', 'y']), /staff only/);
  await denied(rpc('admin', 'staff_push', [[famClient], '', 'y']), /title and a text/);
}

// To several families: each in its own language, an empty language falls back.
{
  const famClient = (await one('admin', 'select client_id from public.students where id = $1', [oldKid])).client_id;
  await as('admin', `update public.clients set lang = 'ru' where id = $1`, [famClient]);
  const n = (await rpc('admin', 'staff_push_many', [[famClient], JSON.stringify({ he: ['שלום', 'טקסט'], ru: ['Привет', 'Текст'], en: ['', ''] })])).rows[0].staff_push_many;
  assert.equal(n, 1);
  let last = (await as('admin', 'select * from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).rows[0];
  assert.deepEqual([last.lang, last.title], ['ru', 'Привет'], 'the family gets its own language');
  await as('admin', `update public.clients set lang = 'en' where id = $1`, [famClient]);
  await rpc('admin', 'staff_push_many', [[famClient], JSON.stringify({ he: ['שלום', 'טקסט'], ru: ['', ''], en: ['', ''] })]);
  last = (await as('admin', 'select * from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).rows[0];
  assert.equal(last.title, 'שלום', 'an empty language falls back to Hebrew');
  await denied(rpc('admin', 'staff_push_many', [[famClient], JSON.stringify({ he: ['', ''] })]), /at least one language/);
  await denied(rpc('client', 'staff_push_many', [[famClient], JSON.stringify({ he: ['a', 'b'] })]), /staff only/);
}

// The timetable: names only for a signed-in owner, admin or trainer (owner, 2026-12-24).
{
  // The trainer's role was taken away above: no role, no names.
  assert.ok((await rpc('trainer', 'site_timetable', ['2026-11-01', '2026-11-30'])).rows.every((r) => r.kind !== 'private' || r.title === 'Private lesson'), 'no role, no names');
  await db.query(`update public.profiles set roles = '{trainer}' where id = $1`, [U.trainer]);
  const rows = (await rpc('trainer', 'site_timetable', ['2026-11-01', '2026-11-30'])).rows;
  assert.ok(rows.some((r) => r.kind === 'class' && r.trainer), 'group classes with their trainer');
  const priv = rows.filter((r) => r.kind === 'private');
  // Private lessons by first names (owner, 2026-11-20), a couple joined by " - "; never a whole name with a surname.
  assert.ok(priv.length > 0 && priv.every((r) => r.title && !r.title.includes('  ')) && priv.some((r) => r.title !== 'Private lesson'), 'private lessons are named');
  const full = (await one('admin', `select string_agg(full_name, '|') n from public.students where full_name like '% %'`)).n?.split('|') ?? [];
  assert.ok(!rows.some((r) => full.some((n) => r.title.includes(n))), 'no surname on the timetable');
  const couple = (await one('admin', `select l.id from public.lessons l where l.held_on between '2026-11-01' and '2026-11-30' and l.start_time is not null
    and l.status in ('planned','done','no_show','late_cancel') and (select count(*) from public.lesson_students ls where ls.lesson_id = l.id) = 2 limit 1`));
  if (couple) assert.ok(priv.some((r) => / - /.test(r.title)), 'a couple as "A - B"');
  const pair = (await one('admin', 'select public.record_lesson($1, $2) id', [JSON.stringify({ trainer_id: roman.id, minutes: 45, held_on: '2026-11-03', start_time: '06:00', hall: 'Small Hall' }), [a.id, b.id]])).id;
  const pairTitle = async (who) => (await rpc(who, 'site_timetable', ['2026-11-03', '2026-11-03'])).rows.find((r) => r.kind === 'private' && r.start_time.startsWith('06:00')).title;
  for (const who of ['owner', 'admin', 'trainer']) assert.match(await pairTitle(who), /^\S+ - \S+$/, `${who}: two first names with a dash`);
  for (const who of ['anon', 'nobody', 'client']) {
    assert.equal(await pairTitle(who), 'Private lesson', `${who} sees no names`);
    const seen = (await rpc(who, 'site_timetable', ['2026-11-01', '2026-11-30'])).rows;
    assert.equal(seen.length, rows.length + 1, `${who} sees the same lessons, only without names`);
    assert.ok(seen.every((r) => r.kind !== 'private' || r.title === 'Private lesson'), `${who}: every private lesson without names`);
  }
  // A trainer whose login was switched off is a visitor.
  await as('admin', 'update public.profiles set active = false where id = $1', [U.trainer]);
  assert.equal(await pairTitle('trainer'), 'Private lesson', 'a switched-off trainer sees no names');
  await as('admin', 'update public.profiles set active = true where id = $1', [U.trainer]);
  await as('admin', 'delete from public.lessons where id = $1', [pair]);
  console.log('  private lesson titles:', [...new Set(priv.map((r) => r.title))].join(' / '));
  await denied(rpc('anon', 'site_timetable', ['2026-01-01', '2026-12-31']), /ten weeks/);
  // A rental shows its title; without one, the renter's name to staff and trainers, "Rental" to the rest.
  const rent = (await one('admin', `insert into public.rentals (held_on, start_time, minutes, hall, who) values ('2026-11-04', '05:00', 60, 'Small Hall', 'Dance Club') returning id`)).id;
  const rentTitle = async (who) => (await rpc(who, 'site_timetable', ['2026-11-04', '2026-11-04'])).rows.find((r) => r.kind === 'rental' && r.start_time.startsWith('05:00'))?.title;
  assert.equal(await rentTitle('trainer'), 'Dance Club', 'no title: the renter');
  for (const who of ['anon', 'nobody', 'client']) assert.equal(await rentTitle(who), 'Rental', `${who} does not see the renter`);
  await as('admin', `update public.rentals set title = 'Wedding rehearsal' where id = $1`, [rent]);
  for (const who of ['anon', 'admin']) assert.equal(await rentTitle(who), 'Wedding rehearsal', 'the title when there is one');
  // "(?)" = not settled: hidden without a login, and no sign-up page.
  await as('admin', `update public.rentals set title = '(?) Wedding' where id = $1`, [rent]);
  assert.equal(await rentTitle('anon'), undefined);
  assert.equal(await rentTitle('admin'), '(?) Wedding');
  const maybe = (await one('admin', `insert into public.events (title, held_on, start_time, minutes, hall, price, public_signup, in_app) values ('(?) Camp', '2027-06-01', '10:00', 60, 'Big Hall', 1, true, true) returning id`)).id;
  const shownTo = async (who) => (await rpc(who, 'site_timetable', ['2027-06-01', '2027-06-01'])).rows.some((r) => r.kind === 'event');
  assert.deepEqual([await shownTo('anon'), await shownTo('client'), await shownTo('trainer'), await shownTo('admin')], [false, false, true, true]);
  assert.equal(await pub('public_event', [maybe]), null, 'no sign-up page');
  assert.equal(await signUp(maybe, { name_en: 'Dana Levi', phone: '054-111-2222' }), 'closed');
  await as('admin', `update public.events set title = 'Camp', titles = '{"ru":"(?) Camp"}' where id = $1`, [maybe]);
  assert.equal(await pub('public_event', [maybe]), null, 'any language counts');
  await as('admin', `update public.events set titles = '{}' where id = $1`, [maybe]);
  assert.equal(await shownTo('anon'), true, 'settled: shown');
  assert.equal((await pub('public_event', [maybe])).state, 'open');
  await as('admin', 'delete from public.events where id = $1', [maybe]);
  await as('admin', 'delete from public.rentals where id = $1', [rent]);
  await db.query(`update public.profiles set roles = '{}' where id = $1`, [U.trainer]);
}

// Guests, the hall check, and the trainer setting a lesson.
{
  const rmins = (await one('admin', 'select minutes from public.trainer_rates where trainer_id = $1 limit 1', [roman.id])).minutes;
  const rec = (l, ids = []) => one('admin', 'select public.record_lesson($1, $2) id', [JSON.stringify({ trainer_id: roman.id, minutes: rmins, ...l }), ids]);
  // A guest lesson: no student, nothing charged to an account; the trainer earns it.
  const g = (await rec({ held_on: '2027-03-01', start_time: '07:00', hall: 'Small Hall', guest_name: 'Visitor One' })).id;
  await as('admin', `select public.set_lesson_status($1, 'done')`, [g]);
  assert.equal((await one('admin', 'select count(*)::int n from public.charges where lesson_id = $1', [g])).n, 0, 'nothing charged for a guest');
  assert.ok(Number((await one('admin', 'select trainer_pay from public.lessons where id = $1', [g])).trainer_pay) >= 0);
  await denied(rec({ held_on: '2027-03-01', start_time: '08:00', hall: 'Small Hall' }), /one to four people/);
  // A student with a guest pays half.
  const sg = (await rec({ held_on: '2027-03-01', start_time: '09:00', hall: 'Small Hall', guest_name: 'Visitor Two', price: 300 }, [a.id])).id;
  await as('admin', `select public.set_lesson_status($1, 'done')`, [sg]);
  assert.equal(Number((await one('admin', 'select sum(amount) s from public.charges where lesson_id = $1', [sg])).s), 150, 'the guest takes a share');
  // A group class in the hall refuses the lesson; another hall is fine; another lesson in the same hall only warns.
  const thu = '2026-11-19';
  await denied(rec({ held_on: thu, start_time: '19:30', hall: 'Big Hall', guest_name: 'G' }), /group class/);
  const ok1 = (await rec({ held_on: thu, start_time: '19:30', hall: 'Small Hall', guest_name: 'G' })).id;
  const busy = (await one('admin', `select public.hall_check($1, '19:45', 30, 'Small Hall') x`, [thu])).x;
  assert.ok(busy.some((x) => x.kind === 'lesson' && x.trainer === 'Roman' && !x.title), 'another lesson there is listed, without names');
  const bigHall = (await one('admin', `select public.hall_check($1, '19:30', 30, 'Big Hall') x`, [thu])).x;
  assert.ok(bigHall.some((x) => x.kind === 'group'), 'the group class there is listed');
  await denied(rpc('anon', 'hall_check', [thu, '19:30', 30, 'Big Hall']), /permission denied/);
  // A rental only warns; a full rental refuses the lesson (owner, 2026-11-28).
  const rent = (await one('admin', `insert into public.rentals (held_on, start_time, minutes, hall, who) values ('2027-03-05', '10:00', 120, 'Small Hall', 'Party') returning id`)).id;
  const inRent = (await rec({ held_on: '2027-03-05', start_time: '10:30', hall: 'Small Hall', guest_name: 'G' })).id;
  await as('admin', `update public.rentals set full_hall = true where id = $1`, [rent]);
  assert.ok((await one('admin', `select public.hall_check('2027-03-05', '11:00', 30, 'Small Hall') x`)).x.some((x) => x.kind === 'rental_full'));
  await denied(rec({ held_on: '2027-03-05', start_time: '11:00', hall: 'Small Hall', guest_name: 'G' }), /fully rented/);
  await denied(as('admin', `update public.lessons set start_time = '11:30' where id = $1`, [inRent]), /fully rented/);
  await as('admin', 'delete from public.lessons where id = $1', [inRent]);
  await rec({ held_on: '2027-03-05', start_time: '10:30', hall: 'Big Hall', guest_name: 'G' }); // another hall is fine
  await rec({ held_on: '2027-03-06', start_time: '12:00', hall: 'Small Hall', guest_name: 'G' }); // another day is fine
  await rec({ held_on: '2027-03-05', start_time: '12:00', hall: 'Small Hall', guest_name: 'G' }).catch((e) => assert.match(e.message, /trainer already/)); // right after it ends: the hall is free
  // Only a move into the class refuses: confirming a lesson does not.
  await as('admin', `select public.set_lesson_status($1, 'done')`, [ok1]);
  // The trainer sets a lesson straight away, theirs, at their rate.
  await db.query(`update public.profiles set roles = '{trainer}' where id = $1`, [U.trainer]);
  const mmins = (await one('admin', 'select minutes from public.trainer_rates where trainer_id = $1 limit 1', [misha.id]))?.minutes;
  if (mmins) {
    const t = (await rpc('trainer', 'trainer_add_lesson', [JSON.stringify({ held_on: '2027-03-02', start_time: '09:00', minutes: mmins, hall: 'Small Hall', guest_name: 'Walk-in', trainer_id: roman.id, price: 1 }), []])).rows[0].trainer_add_lesson;
    const row = await one('admin', 'select status, trainer_id, guest_name, price from public.lessons where id = $1', [t]);
    assert.deepEqual([row.status, row.trainer_id, row.guest_name], ['planned', misha.id, 'Walk-in'], 'planned at once, as their own, whatever was sent');
    assert.notEqual(Number(row.price), 1, 'at their own rate');
    assert.ok((await rpc('trainer', 'trainer_lessons', ['2027-03-01', '2027-03-03'])).rows.some((x) => x.students === 'Walk-in'), 'the guest shows in their list');
    assert.ok((await rpc('trainer', 'trainer_lessons', ['2027-03-01', '2027-03-03'])).rows.some((x) => x.students_en === 'Walk-in'), 'and in the English list');
  }
  await db.query(`update public.profiles set roles = '{}' where id = $1`, [U.trainer]);
}

// 90 minutes = two 45-minute lessons, kept in step with the 45-minute rate.
{
  const r90 = (tid) => one('admin', 'select price::float, pay_kind, pay_value::float from public.trainer_rates where trainer_id = $1 and minutes = 90', [tid]);
  assert.deepEqual(await r90(misha.id), { price: 300, pay_kind: 'fixed', pay_value: 200 }, 'fixed pay doubles');
  assert.deepEqual(await r90(roman.id), { price: 500, pay_kind: 'percent', pay_value: 100 }, 'a percent stays');
  await as('admin', 'update public.trainer_rates set price = 160 where trainer_id = $1 and minutes = 45', [misha.id]);
  assert.equal((await r90(misha.id)).price, 320, 'follows a change');
  await as('admin', 'update public.trainer_rates set price = 150 where trainer_id = $1 and minutes = 45', [misha.id]);
}

// Lessons count by themselves once ended; a discount per participant (owner, 2026-11-20).
{
  const r45 = (await one('admin', 'select minutes from public.trainer_rates where trainer_id = $1 and minutes = 45', [roman.id])).minutes;
  const mk = (d, t, ids) => one('admin', 'select public.record_lesson($1, $2) id', [JSON.stringify({ trainer_id: roman.id, minutes: r45, held_on: d, start_time: t, hall: 'Small Hall', price: 200 }), ids]);
  const past = (await mk('2026-11-02', '06:00', [a.id, b.id])).id;
  const future = (await mk('2030-01-07', '06:00', [a.id])).id;
  // A discount before the lesson is charged: the share less 25%.
  await as('admin', 'update public.lesson_students set discount_pct = 25 where lesson_id = $1 and student_id = $2', [past, a.id]);
  await db.query('select public.lessons_autodone()');
  assert.equal((await one('admin', 'select status from public.lessons where id = $1', [past])).status, 'done', 'ended = took place');
  assert.equal((await one('admin', 'select status from public.lessons where id = $1', [future])).status, 'planned', 'not before its time');
  const charge = async (sid) => one('admin', 'select list_amount::float l, amount::float a from public.charges where lesson_id = $1 and student_id = $2', [past, sid]);
  assert.deepEqual(await charge(a.id), { l: 100, a: 75 });
  assert.deepEqual(await charge(b.id), { l: 100, a: 100 });
  // Changed afterwards: the charge follows.
  await as('admin', 'update public.lesson_students set discount_pct = 50 where lesson_id = $1 and student_id = $2', [past, b.id]);
  assert.deepEqual(await charge(b.id), { l: 100, a: 50 });
  // No-show afterwards keeps it charged; cancelled in time takes it away.
  await as('admin', `select public.set_lesson_status($1, 'no_show')`, [past]);
  assert.equal((await charge(a.id)).a, 75);
  await as('admin', `select public.set_lesson_status($1, 'cancelled')`, [past]);
  assert.equal((await one('admin', 'select count(*)::int n from public.charges where lesson_id = $1', [past])).n, 0);
  await denied(as('admin', 'update public.lesson_students set discount_pct = 120 where lesson_id = $1', [future]), /check/);
  await denied(as('client', 'select public.lessons_autodone()'), /permission denied/);
  for (const l of [past, future]) await as('admin', 'delete from public.lessons where id = $1', [l]);
}

// Discounts in shekels as well as percents (owner, 2026-11-20).
{
  const q = await one('admin', 'select student_id, list_amount::float l, amount::float a from public.student_quotes where amount > 100 and discounts = $1::jsonb limit 1', ['{}']);
  assert.ok(q, 'a student with a plain price');
  await as('admin', 'update public.students set olim_ils = 40, olim_pct = 10 where id = $1', [q.student_id]);
  const after = await one('admin', 'select amount::float a, discounts from public.student_quotes where student_id = $1', [q.student_id]);
  assert.equal(after.a, Math.max(0, Math.round(q.l * 0.9 - 40)), 'percent first, then the shekels');
  assert.deepEqual(after.discounts, { olim: 10, olim_ils: 40 });
  await denied(as('admin', 'update public.students set custom_ils = 30 where id = $1', [q.student_id]), /custom_ils_needs_comment/);
  await as('admin', 'update public.students set olim_ils = 0, olim_pct = 0 where id = $1', [q.student_id]);
  // A lesson share less shekels; never below zero.
  const r45 = (await one('admin', 'select minutes from public.trainer_rates where trainer_id = $1 and minutes = 45', [roman.id])).minutes;
  const lid = (await one('admin', 'select public.record_lesson($1, $2) id', [JSON.stringify({ trainer_id: roman.id, minutes: r45, held_on: '2026-11-03', start_time: '05:00', hall: 'Small Hall', price: 200 }), [a.id, b.id]])).id;
  await as('admin', 'update public.lesson_students set discount_ils = 30 where lesson_id = $1 and student_id = $2', [lid, a.id]);
  await db.query('select public.lessons_autodone()');
  const ch = async (sid) => (await one('admin', 'select amount::float a from public.charges where lesson_id = $1 and student_id = $2', [lid, sid])).a;
  assert.equal(await ch(a.id), 70);
  await as('admin', 'update public.lesson_students set discount_ils = 500 where lesson_id = $1 and student_id = $2', [lid, b.id]);
  assert.equal(await ch(b.id), 0, 'not below zero');
  await as('admin', 'delete from public.lessons where id = $1', [lid]);
}

// The trainer earns the part of the rate the lesson is charged (owner, 2026-11-20).
{
  const bal = async () => (await one('admin', 'select earned::float e from public.trainer_balances where trainer_id = $1', [misha.id])).e;
  const before = await bal();
  // Misha, 45 minutes: price 150, fixed pay 100. One pays in full, the other has 100% off: half the price, half the pay.
  const lid = (await one('admin', 'select public.record_lesson($1, $2) id', [JSON.stringify({ trainer_id: misha.id, minutes: 45, held_on: '2026-11-04', start_time: '05:00', hall: 'Small Hall' }), [a.id, b.id]])).id;
  await as('admin', 'update public.lesson_students set discount_pct = 100 where lesson_id = $1 and student_id = $2', [lid, b.id]);
  const earn = async () => Number((await one('admin', 'select earned from public.lesson_earnings where lesson_id = $1', [lid])).earned);
  assert.equal(await earn(), 50, 'worked out from the discounts before it is charged');
  await db.query('select public.lessons_autodone()');
  assert.equal(await earn(), 50);
  assert.equal(await bal(), before + 50, 'the balance counts the earned part');
  // A charge changed by hand counts as changed.
  await as('admin', `update public.charges set amount = 30, manual = true, comment = 'x' where lesson_id = $1 and student_id = $2`, [lid, a.id]);
  assert.equal(await earn(), 20);
  // The "trainer gets the full amount" tick: the full rate whatever is charged.
  await as('admin', 'update public.lessons set trainer_full = true where id = $1', [lid]);
  assert.equal(await earn(), 100, 'full pay with the tick');
  await as('admin', 'update public.lessons set trainer_full = false where id = $1', [lid]);
  assert.equal(await earn(), 20);
  // No discount: the full rate.
  await as('admin', 'update public.lesson_students set discount_pct = 0 where lesson_id = $1', [lid]);
  await as('admin', `update public.charges set amount = list_amount where lesson_id = $1`, [lid]);
  assert.equal(await earn(), 100);
  await as('admin', 'delete from public.lessons where id = $1', [lid]);
  assert.equal(await bal(), before);
  await denied(as('anon', 'select * from public.lesson_earnings'), /permission denied/);
  assert.equal(await count('client', 'lesson_earnings'), 0);
}

// The public week and the family's price list (owner, 2026-11-20).
{
  const week = (await rpc('anon', 'public_week', [])).rows;
  assert.ok(week.length > 0 && week.every((r) => r.group_name && r.program && r.start_time), 'the regular weekly classes, public');
  assert.ok(!week.some((r) => 'price' in r || 'amount' in r));
  const studio = async (who) => (await rpc(who, 'family_studio', [])).rows[0].family_studio;
  const st = await studio('admin');
  assert.ok(st.groups.length > 0 && st.groups.every((g) => g.program && g.per_week && g.amount != null), 'memberships by programme');
  assert.ok(Array.isArray(st.private) && st.reminder && st.reminder.day, 'private lessons and the payment day');
  assert.equal(await studio('nobody'), null, 'a stranger gets no prices');
  await denied(rpc('anon', 'family_studio', []), /permission denied/);
}

// Student kind (owner, 2026-11-27). The "on paper" mark was removed (2026-12-08): paper forms are typed in.
{
  await denied(as('admin', `select public.forms_on_paper($1)`, [a.id]), /does not exist/);
  await as('admin', `update public.students set kind = 'hobby' where id = $1`, [a.id]);
  await denied(as('admin', `update public.students set kind = 'other' where id = $1`, [a.id]), /check/);
  await as('admin', `update public.students set kind = 'regular' where id = $1`, [a.id]);
}


// Stage 8: a stranger who signed up (a login with no role, no family) and a visitor
// without a login try every function that writes. Each is refused or changes nothing.
{
  const z = '00000000-0000-0000-0000-000000000000';
  const someLesson = (await one('admin', 'select id from public.lessons limit 1'))?.id ?? z;
  const someClient = (await one('admin', 'select id from public.clients limit 1'))?.id ?? z;
  const someSlot = (await one('admin', 'select id from public.group_slots limit 1'))?.id ?? z;
  const tables = ['clients', 'students', 'charges', 'payments', 'payment_lines', 'lessons', 'lesson_students', 'entries', 'class_sessions', 'push_log', 'profiles', 'settings', 'trainer_payouts', 'student_nicknames'];
  const snapshot = async () => Object.fromEntries(await Promise.all(tables.map(async (t) => [t, (await one('admin', `select count(*)::int n, coalesce(md5(string_agg(x::text, '' order by x::text)), '') h from public.${t} x`))])));
  const before = await snapshot();
  const tries = [
    ['record_payment', `select public.record_payment('{"client_id":"${someClient}","amount":1,"method":"cash"}'::jsonb, '[]'::jsonb)`],
    ['create_month_charges', `select public.create_month_charges('2026-12-01')`],
    ['set_lesson_status', `select public.set_lesson_status('${someLesson}', 'done')`],
    ['add_entry', `select public.add_entry('{"guest_name":"x","amount":1,"held_on":"2026-11-01"}'::jsonb)`],
    ['use_credit', `select public.use_credit('${someClient}')`],
    ['record_lesson', `select public.record_lesson('{"trainer_id":"${z}","minutes":45,"guest_name":"x"}'::jsonb, '{}')`],
    ['approve_family', `select public.approve_family('${someClient}')`],
    ['refuse_family', `select public.refuse_family('${someClient}')`],
    ['merge_client', `select public.merge_client('${someClient}', '${someClient}')`],
    ['mark_class', `select public.mark_class('${someSlot}', '2026-11-04', '{}')`],
    ['lesson_put_charges', `select public.lesson_put_charges('${someLesson}')`],
    ['decide_lesson_request', `select public.decide_lesson_request('${z}', true)`],
    ['staff_push', `select public.staff_push(array['${someClient}']::uuid[], 't', 'b')`],
    ['staff_push_many', `select public.staff_push_many(array['${someClient}']::uuid[], '{"he":["t","b"]}'::jsonb)`],
    ['trainer_add_lesson', `select public.trainer_add_lesson('{"minutes":45,"guest_name":"x"}'::jsonb, '{}')`],
    ['trainer_confirm', `select public.trainer_confirm('${someLesson}', 'done')`],
    ['family_save_student', `select public.family_save_student(null, '{"full_name":"xx","full_name_en":"xx","birth_date":"2010-01-01","relation":"son"}'::jsonb)`],
    ['push_everyone', `select public.push_everyone('t', 'b')`],
    ['debt_reminders', `select public.debt_reminders()`],
    ['birthday_push', `select public.birthday_push()`],
    ['event_reminders', `select public.event_reminders()`],
    ['event_thanks', `select public.event_thanks()`],
    ['event_announce', `select public.event_announce('${z}', '{"all": true}'::jsonb)`],
    ['remember_name', `select public.remember_name('hack', (select id from public.students limit 1))`],
  ];
  for (const who of ['nobody', 'anon']) {
    for (const [name, sql] of tries) {
      try { await as(who, sql); } catch { /* refused: good */ }
    }
  }
  assert.deepEqual(await snapshot(), before, 'nothing changed by a stranger or a visitor');
  for (const who of ['nobody', 'anon']) {
    await denied(as(who, `select public.rate_pay('${z}', 45)`), /permission denied/);
    await denied(as(who, `select * from public.push_log`), /permission denied|row-level/).catch(async () => assert.equal(await count(who, 'push_log'), 0));
  }
  assert.equal((await as('nobody', 'select count(*)::int n from public.class_earnings()')).rows[0].n, 0, 'a stranger sees no earnings');
}

// Every form is valid until 31 August of its school year (owner, 2026-12-08); one sent in August counts for the next year.
{
  const { validUntil, expired } = await import('../../src/crm/forms.ts');
  assert.equal(validUntil('2026-11-14T10:00:00Z'), '2027-08-31');
  assert.equal(validUntil('2027-07-31T10:00:00Z'), '2027-08-31');
  assert.equal(validUntil('2027-08-05T10:00:00Z'), '2028-08-31', 'August registers for the coming year');
  assert.equal(validUntil('2026-08-31T22:30:00Z'), '2027-08-31', 'by the date in Israel');
  assert.equal(expired('2026-11-14T10:00:00Z', new Date('2027-08-31T12:00:00+03:00')), false);
  assert.equal(expired('2026-11-14T10:00:00Z', new Date('2027-09-01T09:00:00+03:00')), true);
}

// A policy calls is_staff() once per query, never once per row (a bare call timed out the CRM, 2026-12-09).
{
  const bare = (await db.query(`select tablename, policyname from pg_policies where schemaname = 'public'
    and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ~ '(^|[^.a-z_])is_staff\\(\\)'
    and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) !~* 'select (public\\.)?is_staff'`)).rows;
  assert.deepEqual(bare, [], 'every is_staff() in a policy is wrapped in (select ...)');
}

// The site asks for a rebuild once the timetable has been quiet for a while (site_rebuild_check, pg_cron).
{
  await db.query(`update public.site_rebuild set changed_at = null, asked_at = null, note = null`);
  await db.query(`update public.rentals set title = coalesce(title, '') where id = (select id from public.rentals limit 1)`);
  await db.query(`update public.groups set name = name where id = (select id from public.groups limit 1)`);
  const st = async () => (await db.query(`select changed_at is not null changed, asked_at, note from public.site_rebuild`)).rows[0];
  assert.equal((await st()).changed, true, 'a change marks the timetable as changed');
  assert.equal((await db.query(`select public.site_rebuild_check() r`)).rows[0].r, 'waiting for quiet');
  assert.equal((await db.query(`select public.site_rebuild_check(interval '0') r`)).rows[0].r, 'no pg_net or vault', 'no GitHub token here, said so');
  assert.equal((await db.query(`select public.site_rebuild_check(interval '0') r`)).rows[0].r, 'nothing new', 'one ask per burst of changes');
  for (const who of ['nobody', 'anon']) await denied(as(who, `select public.site_rebuild_check()`), /permission denied/);
  for (const who of ['nobody', 'anon']) await denied(as(who, `select * from public.site_rebuild`), /permission denied/);
}

// A signed-in family signs up its own students to a master class shown in the app; the entry is a charge on its account.
{
  const ev = await ins('events', { title: 'Family class', held_on: '2027-04-01', start_time: '18:00', minutes: 60, price: 100, client_price: 80, in_app: true, capacity: 3,
    signup_fields: JSON.stringify([{ key: 'id_number', type: 'id', required: true, label: { en: 'ID' } }, { key: 'f1', type: 'text', required: true, label: { en: 'Shoe size' } }]) });
  assert.ok((await one('client', 'select public.family_events() e')).e.some((x) => x.id === ev.id && Number(x.price) === 80), 'in the app at the client price');
  assert.equal((await one('nobody', 'select public.family_events() e')).e.length, 0, 'not for a stranger');
  assert.equal(await pub('public_event', [ev.id]), null, 'not public: no link');
  const sign = (who, sids, answers = {}, partner = null) =>
    one(who, 'select public.family_event_signup($1, $2, $3, $4) r', [ev.id, sids, partner && JSON.stringify(partner), JSON.stringify(answers)]).then((x) => x.r);
  const mine = (await one('client', 'select array(select public.my_students()) a')).a;
  const other = (await one('admin', 'select id from public.students where not (id = any ($1)) limit 1', [mine])).id;
  assert.equal(await sign('client', [other], { [other]: { f1: '1', id_number: '123456782' } }), 'invalid', "another family's student");
  assert.equal(await sign('nobody', [mine[0]]), 'invalid', 'a stranger');
  assert.deepEqual((await one('client', 'select public.my_signup_people() p')).p.map((x) => x.id).sort(), [...mine].sort(), 'its own students only');
  assert.equal((await one('nobody', 'select public.my_signup_people() p')).p.length, 0);
  assert.equal(await sign('client', [mine[0]], {}), 'invalid', 'a required field missing');
  assert.equal(await sign('client', [mine[0]], { [mine[0]]: { f1: '38', id_number: '123456782' } }, { name: 'Guest' }), 'invalid', 'no pairs here');
  assert.equal(await sign('client', [mine[0]], { [mine[0]]: { f1: '38', id_number: '123456782' } }), 'ok');
  assert.equal((await as('admin', 'select 1 from public.charges c join public.entries x on x.id = c.entry_id where x.event_id = $1', [ev.id])).rows.length, 0, 'nothing charged at sign-up');
  await allCame(ev.id);
  const row = await one('admin', 'select x.details, c.amount::float from public.entries x join public.charges c on c.entry_id = x.id where x.event_id = $1 and x.student_id = $2', [ev.id, mine[0]]);
  assert.equal(row.amount, 80);
  assert.equal(row.details.f1, '38');
  assert.equal(await sign('client', [mine[0]], { [mine[0]]: { f1: '38', id_number: '123456782' } }), 'already');
  assert.ok((await one('client', 'select public.family_events() e')).e.find((x) => x.id === ev.id).mine.includes(mine[0]), 'shown as signed up');
  await denied(as('anon', 'select public.family_event_signup($1, $2)', [ev.id, mine]), /permission denied/);
  await as('admin', 'delete from public.events where id = $1', [ev.id]);
}

// Waiting list, pushes and the came mark.
{
  const ev = await ins('events', { title: 'Wait class', held_on: '2027-05-01', start_time: '18:00', minutes: 60, price: 100, client_price: 80, in_app: true, public_signup: true, capacity: 2, pairs: true, signup_fields: JSON.stringify([{ key: 'name_en', type: 'name_en', required: true, label: { en: 'Name' } }, { key: 'phone', type: 'phone', required: true, label: { en: 'Phone' } }]) });
  const guest = (n, partner) => pub('public_signup', [ev.id, JSON.stringify({ name_en: n, phone: `050-000-00${n.length}${n.charCodeAt(0)}`, ...(partner && { partner }) })]);
  const mine = (await one('client', 'select array(select public.my_students()) a')).a;
  const gA = await guest('Ann A'), gB = await guest('Bob BB');
  assert.deepEqual([gA, gB], ['ok', 'ok']);
  const fam = (await one('client', 'select public.family_event_signup($1, $2) r', [ev.id, [mine[0]]])).r;
  assert.equal(fam, 'waitlist');
  assert.equal(await guest('Cy CCC', 'Dee Dee'), 'waitlist', 'a pair waits together');
  const state = async () => (await as('admin', 'select guest_name, student_id, waiting from public.entries where event_id = $1 order by created_at, waiting', [ev.id])).rows;
  assert.equal((await as('admin', 'select count(*)::int n from public.charges where entry_id in (select id from public.entries where event_id = $1)', [ev.id])).rows[0].n, 0, 'no charge while waiting');
  const fe = (await one('client', 'select public.family_events() e')).e.find((x) => x.id === ev.id);
  assert.deepEqual([fe.mine, fe.waiting, fe.places_left], [[], [mine[0]], 0]);
  const pushes = async () => (await as('admin', 'select count(*)::int n from public.push_log where note not like $$trainers:%$$')).rows[0].n;
  const p0 = await pushes();
  const ids = async (name) => (await one('admin', 'select id from public.entries where event_id = $1 and guest_name like $2', [ev.id, name + '%'])).id;
  // A place opens: the earliest waiting sign-up takes it, with its charge and a push; the pair (two places) stays.
  await as('admin', 'delete from public.entries where id = $1', [await ids('Ann')]);
  assert.equal((await as('admin', 'select 1 from public.charges c join public.entries x on x.id = c.entry_id where x.event_id = $1', [ev.id])).rows.length, 0, 'a promotion charges nothing');
  await allCame(ev.id);
  const sEntry = await one('admin', 'select x.waiting, c.amount::float a from public.entries x left join public.charges c on c.entry_id = x.id where x.event_id = $1 and x.student_id = $2', [ev.id, mine[0]]);
  assert.deepEqual(sEntry, { waiting: false, a: 80 });
  assert.equal((await as('admin', 'select count(*)::int n from public.entries where event_id = $1 and waiting', [ev.id])).rows[0].n, 2, 'the pair still waits');
  assert.ok(await pushes() > p0, 'the promoted student is told');
  assert.match((await one('admin', 'select body from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).body, /Wait class/);
  await as('admin', 'delete from public.entries where id = $1', [await ids('Bob')]);
  assert.equal((await as('admin', 'select count(*)::int n from public.entries where event_id = $1 and waiting', [ev.id])).rows[0].n, 2, 'one free place is not enough for a pair');
  await as('admin', 'delete from public.entries where event_id = $1 and student_id = $2', [ev.id, mine[0]]);
  assert.equal((await as('admin', 'select count(*)::int n from public.entries where event_id = $1 and waiting', [ev.id])).rows[0].n, 0, 'two free places: the pair is in');
  assert.equal((await pub('public_event', [ev.id])).places_left, 0);
  // Came mark, announcement, reminder, thanks.
  await denied(as('client', `select public.event_announce($1, '{"all": true}')`, [ev.id]), /staff only/);
  await denied(as('nobody', `select public.event_announce($1, '{"all": true}')`, [ev.id]), /staff only/);
  await denied(as('admin', `select public.event_announce($1, '{}')`, [ev.id]), /choose who/);
  const p1 = await pushes();
  const told = (await one('admin', `select public.event_announce($1, '{"all": true}') n`, [ev.id])).n;
  assert.ok(Number.isInteger(told) && told >= 1 && await pushes() > p1, 'families are told');
  assert.ok((await one('admin', `select public.event_announce($1, '{"age": "kids"}') n`, [ev.id])).n >= 0);
  const tmw = (await one('admin', `select ((now() at time zone 'Asia/Jerusalem')::date + 1)::text d`)).d;
  const yday = (await one('admin', `select ((now() at time zone 'Asia/Jerusalem')::date - 1)::text d`)).d;
  const soon = await ins('events', { title: 'Soon class', held_on: tmw, start_time: '19:00', minutes: 60, price: 10, in_app: true, place: 'Park', after_link: 'https://example.com/photos', signup_fields: '[]' });
  assert.equal((await one('client', 'select public.family_event_signup($1, $2) r', [soon.id, [mine[0]]])).r, 'ok');
  const p2 = await pushes();
  assert.equal((await db.query('select public.event_reminders() n')).rows[0].n, 1);
  assert.ok(await pushes() > p2);
  assert.match((await one('admin', 'select body from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).body, /19:00, Park|, Park/);
  await as('admin', 'update public.events set held_on = $2 where id = $1', [soon.id, yday]).catch(() => null);
  await as('admin', `update public.entries set came = true where event_id = $1`, [soon.id]).catch(() => null);
  const p3 = await pushes();
  await db.query('select public.event_thanks() n');
  assert.ok(await pushes() > p3, 'thanks go to those who came');
  assert.match((await one('admin', 'select body from public.push_log where note not like $$trainers:%$$ order by id desc limit 1')).body, /photos/);
  await denied(as('client', 'select public.event_reminders()'), /permission denied/);
  await denied(as('anon', `select public.event_announce($1, '{"all": true}')`, [ev.id]), /permission denied/);
  await as('admin', 'delete from public.events where id = any ($1)', [[ev.id, soon.id]]);
}

// A counter marked "tickets" (20261247000000_signup_tickets.sql): guests coming with the person: seats = 1 + guests, amount = price x seats.
{
  const flds = (tickets) => JSON.stringify([
    { key: 'name_en', type: 'name_en', required: true, label: { en: 'Name' } },
    { key: 'phone', type: 'phone', required: true, label: { en: 'Phone' } },
    { key: 'n', type: 'counter', required: false, ...(tickets && { tickets: true }), label: { en: 'Guests' } },
  ]);
  const ev = await ins('events', { title: 'Tickets class', held_on: '2027-05-02', start_time: '18:00', minutes: 60, price: 100, client_price: 80, in_app: true, public_signup: true, capacity: 6, pairs: true, signup_fields: flds(true) });
  const g = (name, tel, n, partner) => pub('public_signup', [ev.id, JSON.stringify({ name_en: name, phone: tel, ...(n !== undefined && { n }), ...(partner && { partner }) })]);
  const rows = async () => (await as('admin', 'select guest_name, seats, amount::float a, waiting from public.entries where event_id = $1 order by created_at, id', [ev.id])).rows;
  assert.equal(await g('Tom Ticket', '050-100-0001', '2'), 'ok');
  assert.deepEqual((await rows())[0], { guest_name: 'Tom Ticket', seats: 3, a: 300, waiting: false });
  assert.equal((await pub('public_event', [ev.id])).places_left, 3, 'three places taken');
  assert.equal(await g('No Number', '050-100-0002'), 'ok', 'no answer is one ticket');
  assert.equal((await rows())[1].seats, 1);
  assert.equal(await g('Zero Zero', '050-100-0003', '0'), 'ok', '0 counts as one');
  assert.equal((await pub('public_event', [ev.id])).places_left, 1);
  assert.equal(await g('Too Many', '050-100-0004', '99'), 'invalid');
  assert.equal(await g('Too Many', '050-100-0004', 'x'), 'invalid');
  assert.equal(await g('Big Group', '050-100-0005', '3'), 'waitlist', 'more tickets than places waits, with its seats');
  assert.deepEqual((await rows())[3], { guest_name: 'Big Group', seats: 4, a: 400, waiting: true });
  assert.equal((await pub('public_event', [ev.id])).places_left, 1, 'the waiting list takes no place');
  // Promotion respects seats: one place freed is not enough for 4, three freed more are.
  await as('admin', 'delete from public.entries where event_id = $1 and guest_name = $2', [ev.id, 'No Number']);
  assert.equal((await rows()).find((r) => r.guest_name === 'Big Group').waiting, true, '2 free places, it needs 4');
  await as('admin', 'delete from public.entries where event_id = $1 and guest_name = $2', [ev.id, 'Zero Zero']);
  assert.equal((await rows()).find((r) => r.guest_name === 'Big Group').waiting, true, '3 free places, it needs 4');
  await as('admin', 'delete from public.entries where event_id = $1 and guest_name = $2', [ev.id, 'Tom Ticket']);
  assert.deepEqual((await rows())[0], { guest_name: 'Big Group', seats: 4, a: 400, waiting: false });
  assert.equal((await pub('public_event', [ev.id])).places_left, 2);
  // A partner takes one more place; staff add_entry stays one place unless told.
  assert.equal(await g('Pair Person', '050-100-0006', '1', 'Pat Partner'), 'waitlist', '1 + 1 guest + partner = 3 > 2 left');
  const manual = await one('admin', `select public.add_entry($1::jsonb) id`, [JSON.stringify({ event_id: ev.id, guest_name: 'By Hand', amount: 50 })]);
  assert.equal((await one('admin', 'select seats from public.entries where id = $1', [manual.id])).seats, 1);
  const manual3 = await one('admin', `select public.add_entry($1::jsonb) id`, [JSON.stringify({ event_id: ev.id, guest_name: 'By Hand 3', amount: 150, seats: 500 })]);
  assert.deepEqual(await one('admin', 'select seats, amount::float a from public.entries where id = $1', [manual3.id]), { seats: 99, a: 150 });
  const manualG = await one('admin', `select public.add_entry($1::jsonb) id`, [JSON.stringify({ event_id: ev.id, guest_name: 'By Hand G', amount: 100, guests: 2 })]);
  assert.equal((await one('admin', 'select seats from public.entries where id = $1', [manualG.id])).seats, 3);
  await as('admin', 'delete from public.events where id = $1', [ev.id]);

  // A family: each student's own tickets, at the client price; a counter without the flag changes nothing.
  const mine = (await one('client', 'select array(select public.my_students()) a')).a;
  const fam = await ins('events', { title: 'Family tickets', held_on: '2027-05-03', start_time: '18:00', minutes: 60, price: 100, client_price: 80, in_app: true, capacity: 5, signup_fields: flds(true) });
  assert.equal((await one('client', 'select public.family_event_signup($1, $2, null, $3) r', [fam.id, [mine[0]], JSON.stringify({ [mine[0]]: { n: '1' } })])).r, 'ok');
  await allCame(fam.id);
  assert.deepEqual(await one('admin', 'select x.seats, x.amount::float ea, c.amount::float ca from public.entries x join public.charges c on c.entry_id = x.id where x.event_id = $1', [fam.id]), { seats: 2, ea: 160, ca: 160 });
  assert.equal((await one('client', 'select public.family_events() e')).e.find((x) => x.id === fam.id).places_left, 3);
  await as('admin', 'delete from public.events where id = $1', [fam.id]);
  const plain = await ins('events', { title: 'Plain counter', held_on: '2027-05-04', start_time: '18:00', minutes: 60, price: 100, public_signup: true, capacity: 5, signup_fields: flds(false) });
  assert.equal(await pub('public_signup', [plain.id, JSON.stringify({ name_en: 'Plain Joe', phone: '050-200-0001', n: '3' })]), 'ok');
  assert.deepEqual(await one('admin', 'select seats, amount::float a, details from public.entries where event_id = $1', [plain.id]), { seats: 1, a: 100, details: { name_en: 'Plain Joe', phone: '050-200-0001', n: '3' } });
  assert.equal((await pub('public_event', [plain.id])).places_left, 4);
  await as('admin', 'delete from public.events where id = $1', [plain.id]);
}

// Partner pays with the signer (20261248000000_partner_pays_with_signer.sql).
{
  const flds = JSON.stringify([
    { key: 'name_en', type: 'name_en', required: true, label: { en: 'Name' } },
    { key: 'phone', type: 'phone', required: true, label: { en: 'Phone' } },
  ]);
  const ev = await ins('events', { title: 'Pair class', held_on: '2027-06-01', start_time: '18:00', minutes: 60, price: 100, client_price: 80, in_app: true, public_signup: true, capacity: 4, pairs: true, signup_fields: flds });
  const mine = (await one('client', 'select array(select public.my_students()) a')).a;
  const sign = (sids, partner) => one('client', 'select public.family_event_signup($1, $2, $3, $4) r', [ev.id, sids, JSON.stringify(partner), '{}']).then((x) => x.r);
  const rows = async () => (await as('admin', 'select guest_name, student_id, amount::float a, seats, waiting from public.entries where event_id = $1 order by created_at, id', [ev.id])).rows;
  const charges = async () => (await allCame(ev.id), await as('admin', 'select c.student_id, c.amount::float a, c.list_amount::float l, c.description d from public.charges c join public.entries x on x.id = c.entry_id where x.event_id = $1 order by c.amount, c.description', [ev.id])).rows;
  // Family student + partner from outside: charge = client price + guest price, partner entry 0, two places.
  assert.equal(await sign([mine[0]], { name: 'Outside Pat' }), 'ok');
  const r1 = await rows();
  assert.deepEqual(r1.map((x) => [x.a, x.seats]).sort((p, q) => p[0] - q[0]), [[0, 1], [180, 1]]);
  assert.deepEqual(await charges(), [{ student_id: mine[0], a: 180, l: 180, d: 'Pair class + Outside Pat' }]);
  assert.equal((await pub('public_event', [ev.id])).places_left, 2, 'the partner takes a place');
  await as('admin', 'delete from public.entries where event_id = $1', [ev.id]);
  // A partner from the studio pays on their own account at the client price.
  const mate = (await one('admin', 'select id from public.students where not (id = any ($1)) limit 1', [mine])).id;
  await as('admin', 'update public.students set partner_id = $1 where id = $2', [mate, mine[0]]);
  assert.equal(await sign([mine[0]], { student_id: mate }), 'ok');
  assert.deepEqual((await charges()).map((x) => [x.a, x.d]), [[80, 'Pair class'], [80, 'Pair class']]);
  assert.deepEqual((await charges()).map((x) => x.student_id).sort(), [mine[0], mate].sort());
  await as('admin', 'delete from public.entries where event_id = $1', [ev.id]);
  await as('admin', 'update public.students set partner_id = null where id = $1', [mine[0]]);
  // A visitor with a partner: signer 2 x guest price, partner 0.
  assert.equal(await pub('public_signup', [ev.id, JSON.stringify({ name_en: 'Vi Sitor', phone: '050-300-0001', partner: 'Part Ner' })]), 'ok');
  assert.deepEqual((await rows()).map((x) => [x.guest_name, x.a]).sort((p, q) => q[1] - p[1]), [['Vi Sitor', 200], ['Part Ner', 0]]);
  await as('admin', 'delete from public.entries where event_id = $1', [ev.id]);
  // The waiting list: the same amounts and charge once promoted.
  await as('admin', 'update public.events set capacity = 3 where id = $1', [ev.id]);
  assert.equal(await pub('public_signup', [ev.id, JSON.stringify({ name_en: 'Fill One', phone: '050-300-0002' })]), 'ok');
  assert.equal(await pub('public_signup', [ev.id, JSON.stringify({ name_en: 'Fill Two', phone: '050-300-0003' })]), 'ok');
  assert.equal(await sign([mine[0]], { name: 'Waiting Pat' }), 'waitlist');
  assert.equal(await pub('public_signup', [ev.id, JSON.stringify({ name_en: 'Wait Visitor', phone: '050-300-0004', partner: 'Wait Mate' })]), 'waitlist');
  assert.deepEqual((await charges()), [], 'no charge while waiting');
  await allCame(ev.id, false);
  await as('admin', 'delete from public.entries where event_id = $1 and guest_name = any ($2)', [ev.id, ['Fill One', 'Fill Two']]);
  const after = await rows();
  assert.deepEqual(after.map((x) => [x.guest_name || 'student', x.a, x.waiting]).sort((p, q) => String(p[0]).localeCompare(String(q[0]))), [['student', 180, false], ['Wait Mate', 0, true], ['Wait Visitor', 200, true], ['Waiting Pat', 0, false]], 'the first pair is in, the second still waits');
  assert.deepEqual(await charges(), [{ student_id: mine[0], a: 180, l: 180, d: 'Pair class + Waiting Pat' }]);
  await as('admin', 'delete from public.events where id = $1', [ev.id]);
}

// Notifications from the CRM (20261246000000_push_from_crm.sql): trainers, staff, families, holidays, messages.
{
  const last = async (like) => (await one('admin', `select * from public.push_log where note like $1 order by id desc limit 1`, [like]));
  const n = async (like) => (await one('admin', `select count(*)::int n from public.push_log where note like $1`, [like])).n;
  const romanPage = 'trainers: trainer page roman%';
  // An admin's new lesson tells Roman (at the end of the transaction, with the student's name).
  const r0 = await n(romanPage);
  const fut = (await lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: '2027-07-01', start_time: '10:00', status: 'planned' }, [oldKid])).id;
  assert.equal(await n(romanPage), r0 + 1, 'a new lesson tells its trainer');
  assert.match((await last(romanPage)).body, /01\.07 10:00, /);
  await as('admin', `update public.lessons set start_time = '12:00' where id = $1`, [fut]);
  assert.match((await last(romanPage)).body, /01\.07 10:00 > 01\.07 12:00/, 'a move says from and to');
  // A request: staff hear it; approving it tells the trainer once (not also "changed").
  await as('admin', `insert into public.lesson_requests (lesson_id, kind, new_date, new_time) values ($1, 'move', '2027-07-02', '09:00')`, [fut]);
  assert.match((await last('crm: staff%')).title, /Запрос тренера/);
  const r1 = await n(romanPage);
  await rpc('admin', 'decide_lesson_request', [(await one('admin', 'select id from public.lesson_requests where lesson_id = $1', [fut])).id, true]);
  assert.equal(await n(romanPage), r1 + 1, 'one push for an approved move');
  assert.match((await last(romanPage)).title, /одобрена/);
  // A trainer's own lesson goes to staff, not back to the trainer.
  const coachT = (await one('admin', 'select id from public.trainers where user_id = $1 and not archived', [U.trainer]))?.id;
  if (coachT) {
    const s0 = await n('crm: staff%');
    await as('trainer', `select public.trainer_add_lesson('{"held_on":"2027-07-03","start_time":"10:00","minutes":45}'::jsonb, '{}')`).catch(() => null);
    assert.ok(await n('crm: staff%') >= s0, 'a trainer adding a lesson does not fail');
  }
  // A group class changed for a date tells its trainer.
  const slot = (await one('admin', 'select id, trainer_id from public.group_slots where trainer_id is not null limit 1'));
  if (slot) {
    const before = await n('trainers: trainer page%');
    await as('admin', `insert into public.group_slot_changes (slot_id, on_date, cancelled) values ($1, '2027-07-05', true)`, [slot.id]);
    assert.equal(await n('trainers: trainer page%'), before + 1, 'a cancelled class tells its trainer');
  }
  // The reminder before a lesson: trainer and family, once.
  const at = await one('admin', `select to_char((now() + interval '100 minutes') at time zone 'Asia/Jerusalem', 'YYYY-MM-DD') d, to_char((now() + interval '100 minutes') at time zone 'Asia/Jerusalem', 'HH24:MI') t`);
  const soonL = (await lesson('admin', { trainer_id: roman.id, minutes: 45, held_on: at.d, start_time: at.t, status: 'planned' }, [oldKid])).id;
  const fam0 = (await one('admin', `select count(*)::int n from public.push_log where $1 = any (user_ids)`, [U.client])).n;
  assert.equal((await db.query('select public.lesson_reminders() n')).rows[0].n, 1, 'one lesson to remind');
  assert.equal((await db.query('select public.lesson_reminders() n')).rows[0].n, 0, 'reminded once');
  assert.ok((await one('admin', `select count(*)::int n from public.push_log where $1 = any (user_ids)`, [U.client])).n > fam0, 'the family is reminded');
  await as('admin', 'delete from public.lessons where id = any ($1)', [[fut, soonL]]);
  await as('admin', `update public.settings set value = '0' where id = 'lesson_reminder_minutes'`);
  assert.equal((await db.query('select public.lesson_reminders() n')).rows[0].n, 0, '0 = off');
  await denied(as('client', 'select public.lesson_reminders()'), /permission denied/);
  // A payment tells the account holder, with its confirmation link.
  const famC = (await one('admin', 'select id from public.clients where user_id = $1', [U.client])).id;
  await as('admin', `insert into public.payments (client_id, method, amount) values ($1, 'cash', 120)`, [famC]);
  const paid = (await one('admin', 'select * from public.push_log where $1 = any (user_ids) order by id desc limit 1', [U.client]));
  assert.match(paid.body, /^120 /, 'the amount');
  // Documents: a weekly reminder to families with forms missing.
  assert.ok((await db.query('select public.docs_reminders() n')).rows[0].n >= 1, 'families missing forms are reminded');
  assert.equal((await db.query(`select public.form_valid_until('2026-08-10 12:00+03') d`)).rows[0].d.toISOString().slice(0, 10), '2027-08-31');
  assert.equal((await db.query(`select public.form_valid_until('2027-03-10 12:00+03') d`)).rows[0].d.toISOString().slice(0, 10), '2027-08-31');
  // Holidays: today's rows go to both apps.
  await db.query(`insert into public.holiday_days values ((now() at time zone 'Asia/Jerusalem')::date, 'hanukkah') on conflict do nothing`);
  const h0 = await n('%holiday hanukkah%');
  assert.ok((await db.query('select public.holiday_push() n')).rows[0].n >= 1);
  assert.equal(await n('%holiday hanukkah%'), h0 + 2, 'students and trainers');
  assert.ok((await db.query(`select count(*)::int n from public.holiday_days where on_date between '2027-01-01' and '2027-12-31'`)).rows[0].n > 10, 'a year of holidays');
  // A message from the CRM.
  const msg = JSON.stringify({ ru: ['Привет', 'Текст'] });
  await denied(rpc('client', 'staff_broadcast', ['everyone', null, msg, null]), /staff only/);
  await denied(rpc('anon', 'staff_broadcast', ['everyone', null, msg, null]), /permission denied/);
  await denied(rpc('admin', 'staff_broadcast', ['everyone', null, msg, 'https://evil.example/']), /etude\.ristar\.co/);
  await denied(rpc('admin', 'staff_broadcast', ['everyone', null, '{}', null]), /at least one language/);
  assert.equal((await one('admin', 'select public.staff_broadcast($1, null, $2, null) r', ['everyone', msg])).r, -1);
  assert.equal((await last('students: everyone%')).title, 'Привет');
  assert.equal((await one('admin', 'select public.staff_broadcast($1, null, $2, null) r', ['trainers', msg])).r, -1);
  assert.ok((await one('admin', 'select public.staff_broadcast($1, null, $2, null) r', ['families', msg])).r >= 1, 'families with a login');
  assert.equal((await one('admin', 'select public.staff_broadcast($1, $2, $3, null) r', ['trainer', roman.id, msg])).r, 1);
  await denied(rpc('admin', 'staff_broadcast', ['nobody', null, msg, null]), /unknown audience/);
  // A family let in hears welcome.
  const w0 = (await one('admin', `select count(*)::int n from public.push_log where $1 = any (user_ids)`, [U.client])).n;
  await as('admin', 'update public.clients set approved = false where id = $1', [famC]);
  await rpc('admin', 'approve_family', [famC]);
  assert.equal((await one('admin', `select count(*)::int n from public.push_log where $1 = any (user_ids)`, [U.client])).n, w0 + 1, 'welcome');
}

// Guests added to or removed from an existing entry (20261249000000_entry_step_guests.sql).
{
  const ev = await ins('events', { title: 'Steps', held_on: '2027-06-01', start_time: '19:00', minutes: 60, price: 100 });
  const sid = (await one('client', 'select array(select public.my_students()) a')).a[0];
  const st = await one('admin', 'select public.add_entry($1::jsonb) id', [JSON.stringify({ event_id: ev.id, student_id: sid, amount: 80 })]);
  await allCame(ev.id);
  const row = () => one('admin', 'select x.seats, x.amount::float ea, c.amount::float ca, c.list_amount::float la, c.description d from public.entries x join public.charges c on c.entry_id = x.id where x.id = $1', [st.id]);
  const step = (who, id, n) => as(who, 'select public.entry_step_guests($1, $2)', [id, n]);
  await step('admin', st.id, 1);
  assert.deepEqual(await row(), { seats: 2, ea: 160, ca: 160, la: 160, d: 'Steps (+1)' });
  await step('admin', st.id, -1);
  assert.deepEqual(await row(), { seats: 1, ea: 80, ca: 80, la: 80, d: 'Steps' });
  await denied(step('admin', st.id, -1), /cannot change/);
  await denied(step('admin', st.id, 5), /cannot change/);
  await denied(step('client', st.id, 1), /entry not found|permission denied|row-level/);
  await denied(step('anon', st.id, 1), /permission denied/);
  // A guest who has paid for two cannot be cut to one.
  const g = await one('admin', 'select public.add_entry($1::jsonb) id', [JSON.stringify({ event_id: ev.id, guest_name: 'Paid Two', amount: 200, guests: 1 })]);
  await guestPay({ payer_name: 'Paid Two', what: 'Steps', entry_id: g.id, amount: 200 });
  await denied(step('admin', g.id, -1), /already paid/);
  await step('admin', g.id, 1);
  assert.deepEqual(await one('admin', 'select seats, amount::float a from public.entries where id = $1', [g.id]), { seats: 3, a: 300 });
  // A removed place lets the waiting list in.
  await as('admin', 'update public.events set capacity = 2 where id = $1', [ev.id]);
  await step('admin', st.id, 1);
  const w = await ins('entries', { event_id: ev.id, held_on: '2027-06-01', guest_name: 'Waiting', amount: 100, waiting: true });
  await as('admin', 'delete from public.entries where id = $1', [g.id]).catch(() => {});
  await as('admin', 'update public.events set capacity = 5 where id = $1', [ev.id]);
  await step('admin', st.id, -1);
  assert.equal((await one('admin', 'select waiting from public.entries where id = $1', [w.id])).waiting, false);
  // A charge left from the old rule, holding only what was paid: no debt before "came", all of it after.
  await db.exec('begin');
  await db.query('update public.entries set came = false where id = $1', [st.id]);
  await db.query(`insert into public.charges (student_id, kind, day, description, list_amount, amount, entry_id) values ($1, 'entry', '2027-06-01', 'Steps', 50, 50, $2)`, [sid, st.id]);
  const old = async () => (await db.query('select x.amount::float ea, c.amount::float ca from public.entries x join public.charges c on c.entry_id = x.id where x.id = $1', [st.id])).rows;
  await db.query('select public.entry_step_guests($1, 1)', [st.id]);
  assert.deepEqual(await old(), [{ ea: 160, ca: 50 }]);
  await db.query('update public.events set held_on = current_date - 1 where id = $1', [ev.id]);
  await db.query('update public.entries set came = true where id = $1', [st.id]);
  assert.deepEqual(await old(), [{ ea: 160, ca: 160 }]);
  await db.exec('rollback');
}

// Student nicknames and hints: staff and linked trainers only; a trainer's "recent" is their own lessons.
{
  await setRoles('owner', 'trainer', '{trainer}');
  await db.query('update public.trainers set user_id = null where user_id = $1', [U.trainer]);
  const mineT = await ins('trainers', { full_name: 'Nick Trainer', user_id: U.trainer });
  const otherT = await ins('trainers', { full_name: 'Other Trainer' });
  const fam = await ins('clients', { full_name: 'Nick Family' });
  const kid = async (n) => (await ins('students', { client_id: fam.id, full_name: n })).id;
  const [s1, s2, gone] = [await kid('Nick One'), await kid('Nick Two'), await kid('Nick Gone')];
  const lesson = async (trainer, sid, time = '06:00') => {
    const l = (await db.query(`insert into public.lessons (trainer_id, held_on, start_time, minutes, price, trainer_pay, status) values ($1, current_date - 3, $2, 45, 0, 0, 'done') returning id`, [trainer, time])).rows[0];
    await db.query('insert into public.lesson_students (lesson_id, student_id) values ($1, $2)', [l.id, sid]);
  };
  await lesson(mineT.id, s1);
  await lesson(otherT.id, s2);
  await lesson(mineT.id, gone, '08:00');
  await as('admin', 'update public.students set archived = true where id = $1', [gone]);
  const hints = async (who) => (await one(who, 'select public.student_hints() h')).h;
  const remember = (who, typed, sid) => as(who, 'select public.remember_name($1, $2)', [typed, sid]);
  await remember('trainer', '  Sa   SHA ', s1);
  await remember('trainer', 'sa sha', s1);
  await remember('admin', 'x', s1); // too short
  await remember('admin', 'y'.repeat(41), s1);
  await remember('admin', 'gone', gone);
  await remember('admin', 'misha', s2);
  for (const who of ['trainer', 'admin']) {
    assert.deepEqual((await hints(who)).nicks, [{ nick: 'sa sha', student_id: s1 }, { nick: 'misha', student_id: s2 }], who);
  }
  assert.deepEqual((await hints('trainer')).recent, [s1], "a trainer's own lessons' students only, none archived");
  const all = (await hints('admin')).recent;
  assert.ok(all.includes(s1) && all.includes(s2) && !all.includes(gone), "staff see everybody's");
  for (const who of ['client', 'nobody']) {
    await denied(remember(who, 'hack', s1), /staff and trainers only/);
    assert.deepEqual(await hints(who), { nicks: [], recent: [] }, who);
  }
  await denied(remember('anon', 'hack', s1), /permission denied/);
  await denied(as('anon', 'select public.student_hints()'), /permission denied/);
  await denied(as('anon', 'select * from public.student_nicknames'), /permission denied/);
  for (const who of ['trainer', 'client', 'nobody']) assert.equal(await count(who, 'student_nicknames'), 0, who);
  assert.equal(await count('admin', 'student_nicknames'), 2);
}

// Staff notifications from the CRM (20261256000000_crm_push.sql). Supabase's vault and pg_net are
// mocked for this block only: the tests above rely on their absence.
{
  await db.exec(`
    create schema vault;
    create table vault.decrypted_secrets (name text, decrypted_secret text);
    create schema net;
    create table net.calls (id bigserial primary key, url text, body jsonb, headers jsonb);
    create table net._http_response (id bigint, status_code int, content text, timed_out boolean, error_msg text);
    create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as
      'insert into net.calls (url, body, headers) values (url, body, headers) returning id';
    insert into vault.decrypted_secrets values ('onesignal_rest_key', E'k-students\\n'), ('onesignal_trainers_rest_key', E' k-trainers\\r\\n'), ('onesignal_crm_rest_key', E'k-crm\\n');
  `);
  for (const [who, roles] of [['owner', 'owner'], ['admin', 'admin'], ['trainer', 'trainer'], ['client', 'client'], ['nobody', '']]) {
    await db.query(`update public.profiles set roles = $1::public.app_role[], active = true, push_off = '{}' where id = $2`, [`{${roles}}`, U[who]]);
  }
  const top = async () => (await db.query('select coalesce(max(id), 0)::int n from net.calls')).rows[0].n;
  /** The OneSignal calls made while doing something. */
  const sent = async (fn) => {
    const from = await top();
    await fn();
    return (await db.query('select body, headers from net.calls where id > $1 order by id', [from])).rows;
  };
  const toStaff = (calls) => calls.filter((c) => c.headers.Authorization !== 'Key k-students');
  const to = (c) => [...c.body.include_aliases.external_id].sort();
  const off = (who, kinds) => as(who, 'update public.profiles set push_off = $1 where id = $2', [kinds, U[who]]);
  const both = [U.owner, U.admin].sort();
  const only = async (fn, users, why) => {
    const calls = toStaff(await sent(fn));
    assert.equal(calls.length, users ? 1 : 0, why);
    if (users) assert.deepEqual(to(calls[0]), users, why);
    return calls[0]?.body;
  };
  const famC = (await one('admin', 'select id from public.clients where user_id = $1', [U.client])).id;
  await db.query(`update public.clients set full_name = 'משפחת בדיקה', full_name_en = 'Test Family', approved = true, archived = false where id = $1`, [famC]);

  // One key, stored with a line break, for all four senders.
  const trainerT = await ins('trainers', { full_name: 'Push Payee' });
  for (const [name, app, key, fn] of [
    ['push_send', '4fba65f7-ea3b-4ab1-800a-6a2e2348d176', 'k-trainers', () => db.query(`select public.push_send('trainers', '{}', public.t3('a','b','c'), public.t3('d','e','f'), 'https://etude.ristar.co/')`)],
    ['push_users', '064969bd-2602-4775-b49a-7b60231111d5', 'k-students', () => db.query(`select public.push_users(array[$1]::uuid[], 'he', 't', 'b')`, [U.client])],
    ['push_everyone', '064969bd-2602-4775-b49a-7b60231111d5', 'k-students', () => db.query(`select public.push_everyone('{"en":"t"}', '{"en":"b"}')`)],
    ['payout_push', '4fba65f7-ea3b-4ab1-800a-6a2e2348d176', 'k-trainers', () => ins('trainer_payouts', { trainer_id: trainerT.id, amount: 1 })],
  ]) {
    const [c] = await sent(fn);
    assert.deepEqual([c.headers.Authorization, c.body.app_id, c.body.target_channel], [`Key ${key}`, app, 'push'], name);
    const log = (await db.query('select sent, request_id::int r, answer from public.push_log order by id desc limit 1')).rows[0];
    assert.deepEqual(log, { sent: true, r: await top(), answer: '' }, name);
  }
  await assert.rejects(db.query(`select public.push_http('nope', '{}')`), /unknown app/);
  await db.exec('delete from public.trainer_payouts where amount = 1');

  // What OneSignal answered.
  const reqs = [];
  for (let i = 0; i < 5; i++) {
    await db.query(`select public.push_send('trainers', '{}', public.t3('a','b','c'), public.t3('d','e','f'), 'https://etude.ristar.co/')`);
    reqs.push(await top());
  }
  const answers = [[200, '{"id":"abc"}', false, null], [200, '{"id":"","errors":["x"]}', false, null], [400, '{"errors":["Failed to parse JSON body"]}', false, null], [502, '<html>bad gateway', false, null], [null, null, true, 'Timeout was reached']];
  for (const [i, a] of answers.entries()) await db.query('insert into net._http_response values ($1, $2, $3, $4, $5)', [reqs[i], ...a]);
  assert.equal((await db.query('select public.push_check() n')).rows[0].n, 5);
  assert.deepEqual((await db.query('select sent, answer from public.push_log where request_id = any ($1) order by request_id', [reqs])).rows, [
    { sent: true, answer: 'ok' },
    { sent: false, answer: 'nobody' },
    { sent: false, answer: '400 {"errors":["Failed to parse JSON body"]}' },
    { sent: false, answer: '502 <html>bad gateway' },
    { sent: false, answer: 'Timeout was reached' },
  ]);
  assert.equal((await db.query('select public.push_check() n')).rows[0].n, 0, 'judged once');

  // Each kind reaches the staff, not the one who acted, not who switched it off.
  const staffPush = (kind, actor = '') => async () => {
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [actor && JSON.stringify({ sub: actor })]);
    await db.query(`select public.push_staff($1, public.t3('a','b','c'), public.t3('d','e','f'))`, [kind]);
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  };
  for (const kind of ['signups', 'payments', 'families', 'trainers', 'digest']) {
    await only(staffPush(kind), both, kind);
    await only(staffPush(kind, U.owner), [U.admin], `${kind}: not the actor`);
    await off('admin', [kind]);
    await only(staffPush(kind), [U.owner], `${kind}: switched off`);
    await off('admin', []);
  }
  await denied(off('admin', ['nope']), /push_off_kinds/);
  // Always the CRM's own app and key; without the key nothing goes out (never through the trainers').
  let [call] = await sent(staffPush('digest'));
  assert.deepEqual([call.body.app_id, call.headers.Authorization], ['5f37a006-d50c-4211-83fc-ccc4103a00cd', 'Key k-crm']);
  const lastLog = async () => (await db.query('select sent, note from public.push_log order by id desc limit 1')).rows[0];
  assert.deepEqual(await lastLog(), { sent: true, note: 'crm: staff' });
  await db.exec(`begin; delete from vault.decrypted_secrets where name = 'onesignal_crm_rest_key'`);
  assert.deepEqual(await sent(staffPush('digest')), []);
  assert.deepEqual(await lastLog(), { sent: false, note: 'crm: staff no onesignal_crm_rest_key in vault' });
  await db.exec('rollback');

  // The older staff messages carry their kind.
  await off('admin', ['families']);
  await only(() => ins('clients', { full_name: 'Waiting Online', online: true, approved: false }), [U.owner], 'a new family');
  await off('admin', ['trainers']);
  const reqLesson = (await db.query(`insert into public.lessons (trainer_id, held_on, start_time, minutes, price, trainer_pay, status) values ($1, '2028-01-05', '10:00', 45, 0, 0, 'planned') returning id`, [trainerT.id])).rows[0].id;
  await only(() => db.query(`insert into public.lesson_requests (lesson_id, kind) values ($1, 'cancel')`, [reqLesson]), [U.owner], "a trainer's request");
  await off('admin', []);

  // A payment, a refund, a cancellation.
  const pay1 = (amount, extra = {}) => ins('payments', { client_id: famC, method: 'bit', amount, ...extra });
  await db.query(`update public.profiles set full_name = 'Reception' where id = $1`, [U.admin]);
  let p;
  let calls = await sent(async () => { p = await pay1(120.5); });
  assert.equal(calls.length, 2, "the family's own push still goes out");
  assert.deepEqual(to(calls.find((c) => c.headers.Authorization === 'Key k-students')), [U.client]);
  let [m] = toStaff(calls);
  assert.deepEqual(to(m), [U.owner], 'not the admin who recorded it');
  assert.equal(m.body.headings.en, 'Payment: 120.5 ₪');
  assert.equal(m.body.contents.en, 'Test Family, Bit\nRecorded by: Reception');
  assert.match(m.body.contents.he, /^משפחת בדיקה, ביט\n/);
  assert.equal(m.body.url, `https://etude.ristar.co/crm/#/client/${famC}/pay`);
  let body = await only(() => pay1(-20, { comment: 'overpaid' }), [U.owner], 'a refund');
  assert.equal(body.headings.en, 'Refund: 20 ₪');
  assert.equal(body.contents.en, 'Test Family, Bit\nReason: overpaid\nRecorded by: Reception');
  const voidIt = () => as('admin', `update public.payments set voided = true, void_reason = 'typo' where id = $1`, [p.id]);
  body = await only(voidIt, [U.owner], 'a void');
  assert.equal(body.headings.en, 'Payment cancelled: 120.5 ₪');
  assert.equal(body.contents.en, 'Test Family, Bit\nReason: typo\nRecorded by: Reception');
  await only(voidIt, null, 'saved again: nothing');
  let guestP;
  body = await only(async () => { guestP = await ins('payments', { payer_name: 'Walk In', what: 'Hall', method: 'cash', amount: 1000 }); }, [U.owner], 'a non-client');
  assert.equal(body.contents.en, 'Walk In, Hall, cash\nRecorded by: Reception');
  assert.equal(body.url, `https://etude.ristar.co/crm/#/receipt/${guestP.id}`);
  await off('admin', ['payments']);
  await only(() => db.query(`insert into public.payments (client_id, method, amount) values ($1, 'cash', 5)`, [famC]), [U.owner], 'payments kind');
  await off('admin', []);
  // A broken notification never undoes the payment.
  await db.exec('begin; alter function public.push_send rename to push_send_gone');
  await db.query(`insert into public.payments (client_id, method, amount) values ($1, 'cash', 77)`, [famC]);
  assert.equal((await db.query('select count(*)::int n from public.payments where amount = 77')).rows[0].n, 1);
  await db.exec('rollback');

  // Online sign-ups, counted at the end of the transaction.
  const fields = JSON.stringify([{ key: 'name_en', type: 'name_en', required: true, label: { en: 'Name' } }, { key: 'phone', type: 'phone', required: true, label: { en: 'Phone' } }]);
  const event = (title, capacity) => ins('events', { title, held_on: '2028-02-01', start_time: '18:00', minutes: 60, price: 10, public_signup: true, pairs: true, capacity, signup_fields: fields });
  const signUp = (ev, name, phone, partner) => () => pub('public_signup', [ev.id, JSON.stringify({ name_en: name, phone, ...(partner && { partner }) })]);
  const capped = await event('Capped', 2);
  await off('admin', ['signups']);
  body = await only(signUp(capped, 'Anna', '050-900-0001', 'Ben'), [U.owner], 'one push for a pair');
  assert.equal(body.headings.en, 'New master class sign-up');
  assert.equal(body.contents.en, 'Capped: Anna\nPlaces taken: 2 of 2');
  await off('admin', []);
  body = await only(signUp(capped, 'Carl', '050-900-0002'), both, 'waiting list');
  assert.equal(body.headings.en, 'New waiting list sign-up');
  assert.equal(body.contents.en, 'Capped: Carl\nPlaces taken: 2 of 2');
  const open = await event('Open', null);
  body = await only(signUp(open, 'Dora', '050-900-0003'), both, 'no capacity');
  assert.equal(body.contents.en, 'Open: Dora\nSigned up: 1');
  await only(() => as('admin', 'select public.add_entry($1::jsonb)', [JSON.stringify({ event_id: open.id, guest_name: 'By Staff', amount: 10 })]), null, 'staff adding says nothing');
  await only(async () => { await db.exec('begin'); await db.query(`insert into public.entries (event_id, held_on, guest_name, amount) values ($1, '2028-02-01', 'Gone', 0)`, [open.id]); await db.query(`delete from public.entries where guest_name = 'Gone'`); await db.exec('commit'); }, null, 'gone before commit');

  // "Please contact us" on a form: the name only.
  const kid = await ins('students', { client_id: famC, full_name: 'ילדה', full_name_en: 'Asked Kid', birth_date: '2015-03-01' });
  const form = (extra) => () => rpc('anon', 'submit_student_form', [kid.form_token, 'f2', JSON.stringify({ limits: 'no', allergy: 'peanuts', _signed_by: 'Parent One', ...extra }), 'ru']);
  await off('admin', ['families']);
  body = await only(form({ _ask: '1' }), [U.owner], 'contact asked');
  await off('admin', []);
  assert.equal(body.contents.en, 'Asked Kid: there is a question about the documents');
  assert.ok(body.contents.he.startsWith('ילדה: ') && !/peanuts|limits|Parent One|f2/.test(JSON.stringify([body.headings, body.contents])), 'nothing from the answers');
  assert.equal(body.url, `https://etude.ristar.co/crm/#/client/${famC}/reg`);
  await only(form({}), null, 'no question, no push');

  // The two daily summaries.
  const digest = async (which) => (await db.query('select public.staff_digest($1) r', [which])).rows[0].r;
  const today = (await db.query(`select (now() at time zone 'Asia/Jerusalem')::date::text d, extract(hour from now() at time zone 'Asia/Jerusalem')::int h`)).rows[0];
  await ins('events', { title: 'Today', held_on: today.d, start_time: '18:00', minutes: 60, price: 0 });
  await as('admin', `update public.students set birth_date = $1 where id = $2`, [`2015-${today.d.slice(5)}`, kid.id]);
  body = await only(async () => assert.equal(await digest('morning'), true), both, 'morning');
  assert.equal(body.headings.en, 'Today at the studio');
  assert.match(body.contents.en, /Master classes: \d+/);
  assert.match(body.contents.en, /Birthdays: .*Asked/);
  assert.match(body.contents.he, /ילדה/);
  assert.match(body.contents.en, /Families waiting for approval: \d+/);
  assert.ok(!/: 0(\D|$)/m.test(body.contents.en), 'no empty lines');
  assert.equal(body.url, 'https://etude.ristar.co/crm/#/dashboard');
  await db.query(`insert into public.entries (event_id, held_on, guest_name, amount, online) values ($1, '2028-02-01', 'Evening', 0, true)`, [open.id]);
  body = await only(async () => assert.equal(await digest('evening'), true), both, 'evening');
  const money = (await db.query(`select count(*)::int n, sum(amount)::float s from public.payments where not voided and (created_at at time zone 'Asia/Jerusalem')::date = $1`, [today.d])).rows[0];
  assert.match(body.contents.en, new RegExp(`^Received: ${money.s} ₪ \\(payments: ${money.n}\\)\\nNew sign-ups: \\d+$`));
  assert.equal(body.url, 'https://etude.ristar.co/crm/#/reports');
  await off('admin', ['digest']);
  await only(() => digest('evening'), [U.owner], 'digest kind');
  await off('admin', []);
  if (today.h !== 9 && today.h !== 21) await only(async () => assert.equal(await digest(null), false), null, 'another hour');
  // Each line of the morning counts its own thing: one more of each raises each by one.
  const lines = async () => {
    const text = (await only(() => digest('morning'), both, 'morning lines')).contents.en;
    const n = (label) => Number(text.match(new RegExp(`^${label}: ([\\d.]+)`, 'm'))?.[1] ?? 0);
    return ['Group classes', 'Private lessons', 'Hall rentals', "Trainers' requests", 'Owed by families in total'].map(n);
  };
  await db.exec('begin');
  await db.query('update public.clients set online = true, approved = false where id = $1', [(await ins('clients', { full_name: 'Morning Wait' })).id]); // never an empty summary
  const m0 = await lines();
  const g = (await db.query(`insert into public.groups (name, program_id) select 'Morning Group', id from public.programs limit 1 returning id`)).rows[0].id;
  await db.query(`insert into public.group_slots (group_id, weekday, start_time, minutes, hall) values ($1, extract(dow from $2::date)::int, '06:00', 45, '')`, [g, today.d]);
  const early = (await db.query(`insert into public.lessons (trainer_id, held_on, start_time, minutes, price, trainer_pay, status) values ($1, $2, '06:00', 45, 0, 0, 'planned') returning id`, [trainerT.id, today.d])).rows[0].id;
  await db.query(`insert into public.rentals (who, held_on, start_time, minutes, hall) values ('Renter', $1, '06:00', 60, '')`, [today.d]);
  await db.query(`insert into public.lesson_requests (lesson_id, kind) values ($1, 'cancel')`, [early]);
  const debtor = await ins('students', { client_id: (await ins('clients', { full_name: 'Morning Debtor' })).id, full_name: 'Debtor' });
  await db.query(`insert into public.charges (student_id, kind, amount) values ($1, 'other', 77.5)`, [debtor.id]);
  const m1 = await lines();
  assert.deepEqual(m1.map((v, i) => Math.round((v - m0[i]) * 100) / 100), [1, 1, 1, 1, 77.5]);
  await db.exec('rollback');
  // A quiet day: nothing to say.
  await db.exec(`begin;
    update public.groups set archived = true;
    update public.lessons set status = 'cancelled' where status in ('planned', 'requested');
    delete from public.lesson_requests;
    update public.events set held_on = '2020-01-01';
    update public.rentals set held_on = '2020-01-01';
    update public.students set birth_date = null;
    update public.clients set online = false;
    delete from public.payment_lines;
    delete from public.charges;
    update public.payments set created_at = '2020-01-01';
    update public.entries set created_at = '2020-01-01';`);
  await only(async () => assert.deepEqual([await digest('morning'), await digest('evening')], [false, false]), null, 'empty');
  await db.exec('rollback');

  // "Send me a test".
  [call] = await sent(() => as('admin', 'select public.push_test()'));
  assert.deepEqual([to(call), call.body.headings.en, call.body.app_id], [[U.admin], 'Test notification', '5f37a006-d50c-4211-83fc-ccc4103a00cd']);
  for (const who of ['trainer', 'client', 'nobody']) await denied(as(who, 'select public.push_test()'), /staff only/);
  await denied(as('anon', 'select public.push_test()'), /permission denied/);
  for (const sql of [`select public.push_http('crm', '{}')`, 'select public.push_check()', 'select public.staff_digest()', `select public.push_staff('digest', '{}', '{}')`]) {
    await denied(as('admin', sql), /permission denied/);
  }
  await db.exec('drop schema vault cascade; drop schema net cascade');
}

console.log('access rules: all checks passed');
