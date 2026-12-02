-- ---------------------------------------------------------------------
-- Custom roles: admin-defined staff roles with their own permission set
-- ---------------------------------------------------------------------
create table if not exists public.custom_roles (
  id          uuid primary key default gen_random_uuid(),
  name_ar     text not null,
  name_en     text,
  permissions text[] not null default '{}',
  created_at  timestamptz not null default now()
);
alter table public.custom_roles enable row level security;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin','student_affairs','accountant','student','custom'));
alter table public.profiles add column if not exists role_id uuid references public.custom_roles(id) on delete restrict;
alter table public.profiles drop constraint if exists profiles_custom_role_ck;
alter table public.profiles add constraint profiles_custom_role_ck check (role <> 'custom' or role_id is not null);
