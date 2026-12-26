-- Salary stays private to its owner.
create or replace function public.my_salary() returns bigint
language sql stable security definer set search_path = public as $$
  select salary from profiles where id = auth.uid();
$$;
grant execute on function public.my_salary() to authenticated;
revoke select (salary) on public.profiles from anon, authenticated;
