-- =====================================================================
--  El Shorouk Future Training Center — PostgreSQL schema
--  Applied automatically by the API on every start (idempotent).
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------
-- Accounts (replaces Supabase Auth)
-- ---------------------------------------------------------------------
create table if not exists app_users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  password_hash text not null,
  token_version int  not null default 0,   -- bump to sign the user out everywhere
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);

-- one-time e-mail codes (6 digits, hashed, 10 minutes, max 5 attempts)
create table if not exists otp_codes (
  user_id    uuid not null references app_users(id) on delete cascade,
  purpose    text not null,
  code_hash  text not null,
  attempts   int  not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (user_id, purpose)
);

-- codes sent to an address that has no account yet (first-admin setup)
create table if not exists signup_otps (
  email      text not null,
  purpose    text not null,
  code_hash  text not null,
  attempts   int  not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (email, purpose)
);

create table if not exists password_resets (
  token_hash text primary key,
  user_id    uuid not null references app_users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at    timestamptz
);

-- ---------------------------------------------------------------------
-- Settings & CMS pages
-- ---------------------------------------------------------------------
create table if not exists settings (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists pages (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null,
  title_ar    text not null default '',
  title_en    text not null default '',
  content_ar  text not null default '',
  content_en  text not null default '',
  image_url   text,
  published   boolean not null default true,
  show_in_nav boolean not null default false,
  sort_order  int not null default 0,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Academic years & intakes
-- ---------------------------------------------------------------------
create table if not exists academic_years (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  start_date date,
  end_date   date,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists intakes (
  id               uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references academic_years(id) on delete cascade,
  seq              int  not null default 1,
  name_ar          text not null,
  name_en          text not null default '',
  start_date       date,
  end_date         date,
  profile_fee      numeric(12,2) not null default 0 check (profile_fee >= 0),
  is_open          boolean not null default true,
  created_at       timestamptz not null default now(),
  unique (academic_year_id, seq)
);

-- ---------------------------------------------------------------------
-- Programs & per-intake pricing
-- ---------------------------------------------------------------------
create table if not exists programs (
  id             uuid primary key default gen_random_uuid(),
  slug           text unique not null,
  name_ar        text not null,
  name_en        text not null default '',
  short_ar       text not null default '',
  short_en       text not null default '',
  description_ar text not null default '',
  description_en text not null default '',
  duration_ar    text not null default '',
  duration_en    text not null default '',
  icon           text not null default 'GraduationCap',
  image_url      text,
  active         boolean not null default true,
  show_on_site   boolean not null default true,
  sort_order     int not null default 0,
  created_at     timestamptz not null default now()
);

create table if not exists program_prices (
  id           uuid primary key default gen_random_uuid(),
  program_id   uuid not null references programs(id) on delete cascade,
  intake_id    uuid not null references intakes(id) on delete cascade,
  price        numeric(12,2) not null default 0 check (price >= 0),
  installments jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  unique (program_id, intake_id)
);

-- ---------------------------------------------------------------------
-- Dynamic student fields
-- ---------------------------------------------------------------------
create table if not exists custom_fields (
  id           uuid primary key default gen_random_uuid(),
  key          text unique not null,
  label_ar     text not null,
  label_en     text not null default '',
  type         text not null default 'text'
               check (type in ('text','textarea','number','date','email','phone','select','checkbox','image','file')),
  options      jsonb not null default '[]'::jsonb,
  required     boolean not null default false,
  active       boolean not null default true,
  show_in_list boolean not null default false,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Students
-- ---------------------------------------------------------------------
create sequence if not exists student_code_seq start 1;

create table if not exists students (
  id                 uuid primary key default gen_random_uuid(),
  code               text unique not null default ('SF-' || lpad(nextval('student_code_seq')::text, 5, '0')),
  full_name_ar       text not null,
  full_name_en       text,
  national_id        text unique not null,
  birth_date         date,
  gender             text check (gender in ('male','female')),
  governorate        text,
  phone              text not null,
  guardian_name      text,
  guardian_phone     text,
  email              text,
  address            text,
  qualification      text,
  photo_path         text,
  id_card_path       text,
  birth_cert_path    text,
  qualification_path text,
  intake_id          uuid references intakes(id) on delete set null,
  status             text not null default 'active'
                     check (status in ('active','suspended','graduated','withdrawn')),
  notes              text,
  custom_data        jsonb not null default '{}'::jsonb,
  user_id            uuid unique references app_users(id) on delete set null,
  created_by         uuid references app_users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  last_activity_at   timestamptz not null default now(),
  last_activity      text
);
create index if not exists students_last_activity_idx on students (last_activity_at desc);
create index if not exists students_intake_idx on students (intake_id);

-- ---------------------------------------------------------------------
-- Staff / user profiles & custom roles
-- ---------------------------------------------------------------------
create table if not exists custom_roles (
  id          uuid primary key default gen_random_uuid(),
  name_ar     text not null,
  name_en     text,
  permissions text[] not null default '{}',
  created_at  timestamptz not null default now()
);

create table if not exists profiles (
  id         uuid primary key references app_users(id) on delete cascade,
  full_name  text not null default '',
  email      text,
  phone      text,
  role       text not null default 'student'
             check (role in ('admin','student_affairs','accountant','student','custom')),
  role_id    uuid references custom_roles(id) on delete restrict,
  active     boolean not null default true,
  student_id uuid references students(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint profiles_custom_role_ck check (role <> 'custom' or role_id is not null)
);

-- ---------------------------------------------------------------------
-- Enrollments, dues, payment orders, payments
-- ---------------------------------------------------------------------
create table if not exists enrollments (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  program_id uuid not null references programs(id) on delete restrict,
  intake_id  uuid not null references intakes(id) on delete restrict,
  price      numeric(12,2) not null default 0,
  discount   numeric(12,2) not null default 0,
  status     text not null default 'active' check (status in ('active','completed','cancelled')),
  notes      text,
  created_by uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (student_id, program_id, intake_id)
);
create index if not exists enrollments_student_idx on enrollments (student_id);

create table if not exists installments (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references students(id) on delete cascade,
  enrollment_id uuid references enrollments(id) on delete cascade,
  kind          text not null default 'program' check (kind in ('profile_fee','program','other')),
  seq           int  not null default 1,
  name_ar       text not null,
  name_en       text not null default '',
  amount        numeric(12,2) not null check (amount >= 0),
  paid_amount   numeric(12,2) not null default 0 check (paid_amount >= 0),
  due_date      date,
  status        text generated always as (
                  case when paid_amount >= amount then 'paid'
                       when paid_amount > 0 then 'partial'
                       else 'unpaid' end) stored,
  created_at    timestamptz not null default now()
);
create index if not exists installments_student_idx on installments (student_id);
create index if not exists installments_seq_idx on installments (seq, status);

create table if not exists payment_orders (
  id              uuid primary key default gen_random_uuid(),
  number          bigint generated always as identity unique,
  student_id      uuid not null references students(id) on delete cascade,
  amount          numeric(12,2) not null check (amount > 0),
  installment_ids uuid[] not null default '{}',
  status          text not null default 'pending' check (status in ('pending','paid','cancelled')),
  notes           text,
  created_by      uuid references app_users(id) on delete set null,
  created_at      timestamptz not null default now(),
  confirmed_by    uuid references app_users(id) on delete set null,
  confirmed_at    timestamptz,
  cancelled_by    uuid references app_users(id) on delete set null,
  cancelled_at    timestamptz,
  cancel_reason   text,
  payment_id      uuid
);
create index if not exists payment_orders_status_idx on payment_orders (status, created_at desc);

create table if not exists payments (
  id          uuid primary key default gen_random_uuid(),
  receipt_no  bigint generated always as identity unique,
  student_id  uuid not null references students(id) on delete cascade,
  order_id    uuid references payment_orders(id) on delete set null,
  amount      numeric(12,2) not null check (amount > 0),
  method      text not null default 'cash' check (method in ('cash','card','bank_transfer','wallet','other')),
  reference   text,
  notes       text,
  allocations jsonb not null default '[]'::jsonb,
  received_by uuid references app_users(id) on delete set null,
  received_at timestamptz not null default now(),
  voided      boolean not null default false,
  voided_by   uuid references app_users(id) on delete set null,
  voided_at   timestamptz,
  void_reason text
);
create index if not exists payments_student_idx on payments (student_id);

-- ---------------------------------------------------------------------
-- Notifications, activity log, online applications
-- ---------------------------------------------------------------------
create table if not exists notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references app_users(id) on delete cascade,
  title_ar   text not null,
  title_en   text not null default '',
  body_ar    text,
  body_en    text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);

create table if not exists activity_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  actor_name text,
  action     text not null,
  entity     text,
  entity_id  text,
  student_id uuid references students(id) on delete cascade,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_student_idx on activity_log (student_id, created_at desc);
create index if not exists activity_created_idx on activity_log (created_at desc);

create table if not exists applications (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  phone       text not null,
  email       text,
  national_id text,
  program_id  uuid references programs(id) on delete set null,
  message     text,
  status      text not null default 'new' check (status in ('new','contacted','converted','rejected')),
  handled_by  uuid references app_users(id) on delete set null,
  student_id  uuid references students(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Views & functions
-- ---------------------------------------------------------------------
create or replace view student_balances as
select s.id as student_id,
       coalesce(sum(i.amount), 0)                                                   as total_due,
       coalesce(sum(i.paid_amount), 0)                                              as total_paid,
       coalesce(sum(i.amount - i.paid_amount), 0)                                   as remaining,
       coalesce(sum(i.amount - i.paid_amount) filter (where i.due_date < current_date), 0) as overdue
from students s
left join installments i on i.student_id = s.id
group by s.id;

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists students_touch on students;
create trigger students_touch before update on students
for each row execute function touch_updated_at();

-- Apply a payment atomically: allocates the amount over the given installments
-- (or over all unpaid installments, oldest first) and returns the payment id.
create or replace function apply_payment(
  p_student uuid, p_amount numeric, p_installment_ids uuid[], p_method text,
  p_reference text, p_notes text, p_actor uuid, p_order uuid default null
) returns uuid language plpgsql as $$
declare
  v_left numeric := p_amount;
  v_total_remaining numeric;
  v_alloc jsonb := '[]'::jsonb;
  v_take numeric;
  r record;
  v_payment uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  select coalesce(sum(amount - paid_amount), 0) into v_total_remaining
  from installments
  where student_id = p_student and paid_amount < amount
    and (p_installment_ids is null or cardinality(p_installment_ids) = 0 or id = any(p_installment_ids));

  if p_amount > v_total_remaining + 0.001 then raise exception 'AMOUNT_EXCEEDS_REMAINING'; end if;

  for r in
    select id, amount, paid_amount from installments
    where student_id = p_student and paid_amount < amount
      and (p_installment_ids is null or cardinality(p_installment_ids) = 0 or id = any(p_installment_ids))
    order by (kind = 'profile_fee') desc, due_date nulls last, seq, created_at
    for update
  loop
    exit when v_left <= 0;
    v_take := least(v_left, r.amount - r.paid_amount);
    update installments set paid_amount = paid_amount + v_take where id = r.id;
    v_alloc := v_alloc || jsonb_build_object('installment_id', r.id, 'amount', v_take);
    v_left := v_left - v_take;
  end loop;

  insert into payments (student_id, order_id, amount, method, reference, notes, allocations, received_by)
  values (p_student, p_order, p_amount, coalesce(p_method, 'cash'), p_reference, p_notes, v_alloc, p_actor)
  returning id into v_payment;

  if p_order is not null then
    update payment_orders set status = 'paid', confirmed_by = p_actor, confirmed_at = now(), payment_id = v_payment
    where id = p_order and status = 'pending';
    if not found then raise exception 'ORDER_NOT_PENDING'; end if;
  end if;

  update students set last_activity_at = now() where id = p_student;
  return v_payment;
end $$;

create or replace function void_payment(p_payment uuid, p_actor uuid, p_reason text)
returns void language plpgsql as $$
declare a jsonb; v_student uuid; v_order uuid;
begin
  select student_id, order_id into v_student, v_order from payments where id = p_payment and not voided for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  for a in select * from jsonb_array_elements((select allocations from payments where id = p_payment)) loop
    update installments
       set paid_amount = greatest(0, paid_amount - (a->>'amount')::numeric)
     where id = (a->>'installment_id')::uuid;
  end loop;
  update payments set voided = true, voided_by = p_actor, voided_at = now(), void_reason = p_reason where id = p_payment;
  if v_order is not null then
    update payment_orders set status = 'pending', confirmed_by = null, confirmed_at = null, payment_id = null where id = v_order;
  end if;
  update students set last_activity_at = now() where id = v_student;
end $$;

create or replace function dashboard_stats() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'students',        (select count(*) from students),
    'new_month',       (select count(*) from students where created_at >= date_trunc('month', now())),
    'total_due',       (select coalesce(sum(amount), 0) from installments),
    'remaining',       (select coalesce(sum(amount - paid_amount), 0) from installments),
    'overdue',         (select coalesce(sum(amount - paid_amount), 0) from installments where due_date < current_date),
    'collected',       (select coalesce(sum(amount), 0) from payments where not voided),
    'today',           (select coalesce(sum(amount), 0) from payments where not voided and received_at >= date_trunc('day', now())),
    'pending_orders',  (select count(*) from payment_orders where status = 'pending'),
    'pending_amount',  (select coalesce(sum(amount), 0) from payment_orders where status = 'pending'),
    'new_apps',        (select count(*) from applications where status = 'new'),
    'by_program',      (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
                          select p.name_ar, p.name_en, count(e.id) as n
                          from programs p left join enrollments e on e.program_id = p.id and e.status <> 'cancelled'
                          group by p.id) x)
  );
$$;

-- ---------------------------------------------------------------------
-- Search performance (trigram GIN indexes make ILIKE '%text%' index-assisted)
-- ---------------------------------------------------------------------
create index if not exists students_name_ar_trgm on students using gin (full_name_ar gin_trgm_ops);
create index if not exists students_name_en_trgm on students using gin (full_name_en gin_trgm_ops);
create index if not exists students_code_trgm    on students using gin (code gin_trgm_ops);
create index if not exists students_nid_trgm     on students using gin (national_id gin_trgm_ops);
create index if not exists students_phone_trgm   on students using gin (phone gin_trgm_ops);
create index if not exists students_gphone_trgm  on students using gin (guardian_phone gin_trgm_ops);
create index if not exists students_status_idx   on students (status);
create index if not exists enrollments_program_idx on enrollments (program_id, student_id);
create index if not exists enrollments_intake_idx2 on enrollments (intake_id, student_id);
create index if not exists payment_orders_student_idx on payment_orders (student_id);
create index if not exists payments_received_idx on payments (received_at desc);
create index if not exists profiles_role_idx on profiles (role, created_at desc);
create index if not exists profiles_name_trgm on profiles using gin (full_name gin_trgm_ops);
create index if not exists profiles_email_trgm on profiles using gin (email gin_trgm_ops);

-- Student search with every filter; most recent activity first.
create or replace function search_students(
  p_q text default null, p_program uuid default null, p_intake uuid default null, p_year uuid default null,
  p_status text default null, p_inst int default null, p_inst_state text default null, p_pay text default null,
  p_limit int default 25, p_offset int default 0
) returns table (id uuid, total bigint)
language sql stable as $$
  with f as (
    select s.id, s.last_activity_at
    from students s
    where (p_q is null or s.full_name_ar ilike '%' || p_q || '%' or s.full_name_en ilike '%' || p_q || '%'
           or s.code ilike '%' || p_q || '%' or s.national_id like '%' || p_q || '%'
           or s.phone like '%' || p_q || '%' or s.guardian_phone like '%' || p_q || '%')
      and (p_status is null or s.status = p_status)
      and (p_intake is null or s.intake_id = p_intake
           or exists (select 1 from enrollments e where e.student_id = s.id and e.intake_id = p_intake))
      and (p_year is null
           or exists (select 1 from intakes i where i.id = s.intake_id and i.academic_year_id = p_year)
           or exists (select 1 from enrollments e join intakes i on i.id = e.intake_id where e.student_id = s.id and i.academic_year_id = p_year))
      and (p_program is null
           or exists (select 1 from enrollments e where e.student_id = s.id and e.program_id = p_program and e.status <> 'cancelled'))
      and (p_inst is null
           or exists (select 1 from installments i join enrollments e on e.id = i.enrollment_id
                      where i.student_id = s.id and i.seq = p_inst and i.kind = 'program' and e.status <> 'cancelled'
                        and (p_program is null or e.program_id = p_program)
                        and (p_inst_state is null
                             or (p_inst_state = 'paid' and i.status = 'paid')
                             or (p_inst_state = 'unpaid' and i.status <> 'paid')
                             or (p_inst_state = 'partial' and i.status = 'partial')
                             or (p_inst_state = 'overdue' and i.status <> 'paid' and i.due_date < current_date))))
      and (p_pay is null or (
        select case p_pay
                 when 'fully_paid' then t.due > 0 and t.rem <= 0
                 when 'remaining' then t.rem > 0
                 when 'overdue' then t.od > 0
                 when 'no_dues' then t.due = 0
                 when 'profile_fee_unpaid' then t.pf_unpaid
                 else true end
        from (select coalesce(sum(i.amount), 0) due,
                     coalesce(sum(i.amount - i.paid_amount), 0) rem,
                     coalesce(sum(i.amount - i.paid_amount) filter (where i.due_date < current_date), 0) od,
                     coalesce(bool_or(i.kind = 'profile_fee' and i.status <> 'paid'), false) pf_unpaid
              from installments i where i.student_id = s.id) t))
  )
  select f.id, count(*) over () as total from f order by f.last_activity_at desc limit p_limit offset p_offset;
$$;

-- ---------------------------------------------------------------------
-- Seed data
-- ---------------------------------------------------------------------
-- (only on a brand-new database, so programs the admin deletes don't come back on restart)
insert into programs (slug, name_ar, name_en, short_ar, short_en, icon, sort_order)
select * from (values
 ('health-services', 'الخدمات الصحية', 'Health Services',
  'برامج تدريبية متخصصة في مجالات الرعاية والخدمات الصحية.', 'Specialized training programs in healthcare and medical services.', 'HeartPulse', 1),
 ('information-technology', 'تكنولوجيا المعلومات', 'Information Technology',
  'برمجة، شبكات، دعم فني وتطبيقات الحاسب.', 'Programming, networking, technical support and computer applications.', 'Cpu', 2)
) v(slug, name_ar, name_en, short_ar, short_en, icon, sort_order)
where not exists (select 1 from programs) and not exists (select 1 from app_users);
