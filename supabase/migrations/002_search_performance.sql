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
