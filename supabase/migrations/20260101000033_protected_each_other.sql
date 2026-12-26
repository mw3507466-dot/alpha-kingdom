-- كيان وشارلوك يشيلوا مناصب بعض بس، والأدمن والحظر مقفولين على الكل.
create or replace function public.protect_admin_position() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_protected_admin(auth.uid()) and exists (
    select 1 from protected_admins pa join profiles p on p.id = pa.user_id
    where old.holder_name in (p.username, p.anime_nickname)
  ) then
    raise exception 'founder_protected';
  end if;
  return old;
end $$;
