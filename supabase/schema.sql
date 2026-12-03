-- =====================================================================
--  El Shorouk Future Training Center — database schema
--  Run this whole file once in: Supabase Dashboard → SQL Editor → New query
--  It is safe to re-run (uses IF NOT EXISTS / CREATE OR REPLACE).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Settings (site content, theme, home sections, translations, permissions)
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Custom CMS pages
-- ---------------------------------------------------------------------
create table if not exists public.pages (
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
-- Academic years & intakes (دفعات)
-- ---------------------------------------------------------------------
create table if not exists public.academic_years (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  start_date date,
  end_date   date,
  is_current boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.intakes (
  id               uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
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
create table if not exists public.programs (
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

-- installments template: [{ "name_ar": "القسط الأول", "name_en": "1st installment", "amount": 1000, "due_date": "2026-10-01" }]
create table if not exists public.program_prices (
  id           uuid primary key default gen_random_uuid(),
  program_id   uuid not null references public.programs(id) on delete cascade,
  intake_id    uuid not null references public.intakes(id) on delete cascade,
  price        numeric(12,2) not null default 0 check (price >= 0),
  installments jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  unique (program_id, intake_id)
);

-- ---------------------------------------------------------------------
-- Dynamic student fields (applied to every student, old and new)
-- ---------------------------------------------------------------------
create table if not exists public.custom_fields (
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
create sequence if not exists public.student_code_seq start 1;

create table if not exists public.students (
  id                 uuid primary key default gen_random_uuid(),
  code               text unique not null default ('SF-' || lpad(nextval('public.student_code_seq')::text, 5, '0')),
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
  intake_id          uuid references public.intakes(id) on delete set null,
  status             text not null default 'active'
                     check (status in ('active','suspended','graduated','withdrawn')),
  notes              text,
  custom_data        jsonb not null default '{}'::jsonb,
  user_id            uuid unique references auth.users(id) on delete set null,
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  last_activity_at   timestamptz not null default now(),
  last_activity      text
);
create index if not exists students_last_activity_idx on public.students (last_activity_at desc);
create index if not exists students_intake_idx on public.students (intake_id);

-- ---------------------------------------------------------------------
-- Staff / user profiles
-- ---------------------------------------------------------------------
create table if not exists public.custom_roles (
  id          uuid primary key default gen_random_uuid(),
  name_ar     text not null,
  name_en     text,
  permissions text[] not null default '{}',
  created_at  timestamptz not null default now()
);

create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default '',
  email      text,
  phone      text,
  role       text not null default 'student'
             check (role in ('admin','student_affairs','accountant','student','custom')),
  role_id    uuid references public.custom_roles(id) on delete restrict,
  active     boolean not null default true,
  student_id uuid references public.students(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Enrollments
-- ---------------------------------------------------------------------
create table if not exists public.enrollments (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  program_id uuid not null references public.programs(id) on delete restrict,
  intake_id  uuid not null references public.intakes(id) on delete restrict,
  price      numeric(12,2) not null default 0,
  discount   numeric(12,2) not null default 0,
  status     text not null default 'active' check (status in ('active','completed','cancelled')),
  notes      text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (student_id, program_id, intake_id)
);
create index if not exists enrollments_student_idx on public.enrollments (student_id);

-- ---------------------------------------------------------------------
-- Dues / installments
-- ---------------------------------------------------------------------
create table if not exists public.installments (
  id            uuid primary key default gen_random_uuid(),
  student_id    uuid not null references public.students(id) on delete cascade,
  enrollment_id uuid references public.enrollments(id) on delete cascade,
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
create index if not exists installments_student_idx on public.installments (student_id);
create index if not exists installments_seq_idx on public.installments (seq, status);

-- ---------------------------------------------------------------------
-- Payment orders (إذن دفع) & payments
-- ---------------------------------------------------------------------
create table if not exists public.payment_orders (
  id              uuid primary key default gen_random_uuid(),
  number          bigint generated always as identity unique,
  student_id      uuid not null references public.students(id) on delete cascade,
  amount          numeric(12,2) not null check (amount > 0),
  installment_ids uuid[] not null default '{}',
  status          text not null default 'pending' check (status in ('pending','paid','cancelled')),
  notes           text,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  confirmed_by    uuid references auth.users(id) on delete set null,
  confirmed_at    timestamptz,
  cancelled_by    uuid references auth.users(id) on delete set null,
  cancelled_at    timestamptz,
  cancel_reason   text,
  payment_id      uuid
);
create index if not exists payment_orders_status_idx on public.payment_orders (status, created_at desc);

create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  receipt_no  bigint generated always as identity unique,
  student_id  uuid not null references public.students(id) on delete cascade,
  order_id    uuid references public.payment_orders(id) on delete set null,
  amount      numeric(12,2) not null check (amount > 0),
  method      text not null default 'cash' check (method in ('cash','card','bank_transfer','wallet','other')),
  reference   text,
  notes       text,
  allocations jsonb not null default '[]'::jsonb,
  received_by uuid references auth.users(id) on delete set null,
  received_at timestamptz not null default now(),
  voided      boolean not null default false,
  voided_by   uuid references auth.users(id) on delete set null,
  voided_at   timestamptz,
  void_reason text
);
create index if not exists payments_student_idx on public.payments (student_id);

-- ---------------------------------------------------------------------
-- Notifications, activity log, online applications
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  title_ar   text not null,
  title_en   text not null default '',
  body_ar    text,
  body_en    text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.activity_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  actor_name text,
  action     text not null,
  entity     text,
  entity_id  text,
  student_id uuid references public.students(id) on delete cascade,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_student_idx on public.activity_log (student_id, created_at desc);
create index if not exists activity_created_idx on public.activity_log (created_at desc);

create table if not exists public.applications (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  phone       text not null,
  email       text,
  national_id text,
  program_id  uuid references public.programs(id) on delete set null,
  message     text,
  status      text not null default 'new' check (status in ('new','contacted','converted','rejected')),
  handled_by  uuid references auth.users(id) on delete set null,
  student_id  uuid references public.students(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Views (security_invoker so they never bypass RLS)
-- ---------------------------------------------------------------------
create or replace view public.student_balances with (security_invoker = true) as
select s.id as student_id,
       coalesce(sum(i.amount), 0)                                                   as total_due,
       coalesce(sum(i.paid_amount), 0)                                              as total_paid,
       coalesce(sum(i.amount - i.paid_amount), 0)                                   as remaining,
       coalesce(sum(i.amount - i.paid_amount) filter (where i.due_date < current_date), 0) as overdue
from public.students s
left join public.installments i on i.student_id = s.id
group by s.id;

-- ---------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists students_touch on public.students;
create trigger students_touch before update on public.students
for each row execute function public.touch_updated_at();

-- Apply a payment atomically: allocates the amount over the given installments
-- (or over all unpaid installments, oldest first) and returns the payment id.
create or replace function public.apply_payment(
  p_student uuid, p_amount numeric, p_installment_ids uuid[], p_method text,
  p_reference text, p_notes text, p_actor uuid, p_order uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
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

create or replace function public.void_payment(p_payment uuid, p_actor uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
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

create or replace function public.dashboard_stats() returns jsonb
language sql stable security definer set search_path = public as $$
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
-- Student search with every filter (used by the students list & CSV export).
-- Results are ordered so that the student with the most recent activity comes first.
-- ---------------------------------------------------------------------
-- Search performance (scales to 100k+ students)
-- Trigram GIN indexes make  ILIKE '%text%'  index-assisted.
-- ---------------------------------------------------------------------
create extension if not exists pg_trgm with schema extensions;

create index if not exists students_name_ar_trgm on public.students using gin (full_name_ar extensions.gin_trgm_ops);
create index if not exists students_name_en_trgm on public.students using gin (full_name_en extensions.gin_trgm_ops);
create index if not exists students_code_trgm    on public.students using gin (code extensions.gin_trgm_ops);
create index if not exists students_nid_trgm     on public.students using gin (national_id extensions.gin_trgm_ops);
create index if not exists students_phone_trgm   on public.students using gin (phone extensions.gin_trgm_ops);
create index if not exists students_gphone_trgm  on public.students using gin (guardian_phone extensions.gin_trgm_ops);
create index if not exists students_status_idx   on public.students (status);
create index if not exists enrollments_program_idx on public.enrollments (program_id, student_id);
create index if not exists enrollments_intake_idx2 on public.enrollments (intake_id, student_id);
create index if not exists payment_orders_student_idx on public.payment_orders (student_id);
create index if not exists payments_received_idx on public.payments (received_at desc);
create index if not exists profiles_role_idx on public.profiles (role, created_at desc);
create index if not exists profiles_name_trgm on public.profiles using gin (full_name extensions.gin_trgm_ops);
create index if not exists profiles_email_trgm on public.profiles using gin (email extensions.gin_trgm_ops);

create or replace function public.search_students(
  p_q text default null, p_program uuid default null, p_intake uuid default null, p_year uuid default null,
  p_status text default null, p_inst int default null, p_inst_state text default null, p_pay text default null,
  p_limit int default 25, p_offset int default 0
) returns table (id uuid, total bigint)
language sql stable security definer set search_path = public, extensions as $$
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
      -- balance is only computed (per student, via index) when a payment-state filter is used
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
revoke all on function public.search_students(text, uuid, uuid, uuid, text, int, text, text, int, int) from public, anon, authenticated;
grant execute on function public.search_students(text, uuid, uuid, uuid, text, int, text, text, int, int) to service_role;

revoke all on function public.dashboard_stats() from public, anon, authenticated;
grant execute on function public.dashboard_stats() to service_role;

revoke all on function public.apply_payment(uuid, numeric, uuid[], text, text, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.void_payment(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.apply_payment(uuid, numeric, uuid[], text, text, text, uuid, uuid) to service_role;
grant execute on function public.void_payment(uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------
-- Row Level Security
-- All private data is read/written only by the server (service role key)
-- after the app checks the user's role & permissions. The publishable key can only
-- read published website content.
-- ---------------------------------------------------------------------
alter table public.settings        enable row level security;
alter table public.custom_roles    enable row level security;
alter table public.pages           enable row level security;
alter table public.academic_years  enable row level security;
alter table public.intakes         enable row level security;
alter table public.programs        enable row level security;
alter table public.program_prices  enable row level security;
alter table public.custom_fields   enable row level security;
alter table public.students        enable row level security;
alter table public.profiles        enable row level security;
alter table public.enrollments     enable row level security;
alter table public.installments    enable row level security;
alter table public.payment_orders  enable row level security;
alter table public.payments        enable row level security;
alter table public.notifications   enable row level security;
alter table public.activity_log    enable row level security;
alter table public.applications    enable row level security;

drop policy if exists "public read site settings" on public.settings;
create policy "public read site settings" on public.settings for select
  using (key in ('site','theme','home','nav','footer','translations'));

drop policy if exists "public read pages" on public.pages;
create policy "public read pages" on public.pages for select using (published);

drop policy if exists "public read programs" on public.programs;
create policy "public read programs" on public.programs for select using (active and show_on_site);

drop policy if exists "own notifications" on public.notifications;
create policy "own notifications" on public.notifications for select using (user_id = auth.uid());

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select using (id = auth.uid());

-- Table privileges (newer Supabase projects don't auto-grant). RLS still restricts anon/authenticated.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
grant select on public.settings, public.pages, public.programs, public.notifications, public.profiles to anon, authenticated;

revoke all on public.student_balances from anon, authenticated;

-- ---------------------------------------------------------------------
-- Storage buckets
--   documents : private (student photos, ID cards, certificates)
--   public    : public  (logo, program images, page images)
-- Uploads use signed upload URLs created by the server.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('public', 'public', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Seed data
-- ---------------------------------------------------------------------
insert into public.programs (slug, name_ar, name_en, short_ar, short_en, icon, sort_order)
values
 ('health-services', 'الخدمات الصحية', 'Health Services',
  'برامج تدريبية متخصصة في مجالات الرعاية والخدمات الصحية.', 'Specialized training programs in healthcare and medical services.', 'HeartPulse', 1),
 ('information-technology', 'تكنولوجيا المعلومات', 'Information Technology',
  'برمجة، شبكات، دعم فني وتطبيقات الحاسب.', 'Programming, networking, technical support and computer applications.', 'Cpu', 2)
on conflict (slug) do nothing;

-- constraint: a custom role must reference custom_roles
alter table public.profiles drop constraint if exists profiles_custom_role_ck;
alter table public.profiles add constraint profiles_custom_role_ck check (role <> 'custom' or role_id is not null);
