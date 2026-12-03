-- Table privileges (newer Supabase projects don't auto-grant). RLS still restricts anon/authenticated.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
grant select on public.settings, public.pages, public.programs, public.notifications, public.profiles to anon, authenticated;
revoke all on public.student_balances from anon, authenticated;
