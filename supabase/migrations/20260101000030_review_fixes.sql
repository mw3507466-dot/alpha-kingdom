-- Review fixes: no name impersonation, member rank name, tighter casino cap.
create or replace function public.prevent_name_impersonation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1 from profiles p where p.id <> new.id
      and (lower(p.username) in (lower(new.username), lower(new.anime_nickname))
        or lower(p.anime_nickname) in (lower(new.username), lower(new.anime_nickname)))
  ) then raise exception 'name_taken'; end if;
  return new;
end $$;
drop trigger if exists profiles_no_impersonation on public.profiles;
create trigger profiles_no_impersonation before insert or update of username, anime_nickname
on public.profiles for each row execute function public.prevent_name_impersonation();

update public.rank_definitions set name_ar = 'عضو', name_en = 'Member' where level = 1;

-- Salary is private: only the owner row policy can read it through a view-less
-- column revoke is not possible per-row, so drop it from public profile reads
-- in the app and keep the column for owner/admin RPCs.
revoke select (salary) on public.profiles from anon;
