-- Branch numbers: last activity per member + richer guild statistics.

alter table public.profiles add column if not exists last_seen timestamptz;
update public.profiles set last_seen = updated_at where last_seen is null;

-- Called after login so "active in the last 7 days" stays true.
create or replace function public.touch_last_seen() returns void
language plpgsql security definer set search_path = public as $$
begin
  update profiles set last_seen = now() where id = auth.uid();
end $$;
grant execute on function public.touch_last_seen() to authenticated;

-- One row per branch: members, active (seen in 7 days), admins and points.
drop view if exists public.guild_stats;
create view public.guild_stats with (security_invoker = true) as
  select
    g.id as guild_id,
    count(p.id)::int as member_count,
    count(p.id) filter (where p.last_seen > now() - interval '7 days')::int as active_count,
    count(distinct gl.user_id)::int as admin_count,
    coalesce(sum(w.balance), 0)::bigint as points
  from guilds g
  left join profiles p on p.guild_id = g.id and p.status <> 'banned'
  left join guild_leaders gl on gl.guild_id = g.id and gl.is_active
  left join wallets w on w.user_id = p.id
  group by g.id;
grant select on public.guild_stats to authenticated;
