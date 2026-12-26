-- الأدمن ثابت للأبد لكيان وشارلوك، محدش يقدر يشيله.
create or replace function public.protect_admin_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_protected_admin(old.user_id)
     and exists (select 1 from roles where id = old.role_id and key in ('founder', 'president', 'admin')) then
    raise exception 'founder_protected';
  end if;
  return old;
end $$;
