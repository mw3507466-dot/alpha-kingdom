-- الأدمن ثابت للأبد، وشارلوك وكيان يشيلوا مناصب بعض بس
create or replace function public.protect_admin_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' and exists (
    select 1 from public.profiles p where p.id = old.user_id and p.is_protected
  ) and old.role_key in ('founder','president','admin') then
    raise exception 'protected_account';
  end if;
  return old;
end $$;
