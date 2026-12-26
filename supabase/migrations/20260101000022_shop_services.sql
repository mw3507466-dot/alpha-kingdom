-- Shop is services now. Prices live here so any admin can change them.
create table if not exists public.shop_services (
  key text primary key,
  name_ar text not null,
  name_en text not null,
  price bigint not null check (price between 1 and 100000),
  sort_order int not null default 0
);
insert into public.shop_services (key, name_ar, name_en, price, sort_order) values
  ('warning_review', 'مراجعة الإنذار', 'Warning review', 1000, 1),
  ('title_change', 'تغيير اللقب', 'Title change', 500, 2),
  ('guild_visit', 'زيارة النقابة', 'Guild visit', 2400, 3),
  ('high_rank_meeting', 'مقابلة رتبة عليا', 'High-rank meeting', 5000, 4)
on conflict (key) do nothing;
alter table public.shop_services enable row level security;
grant select on public.shop_services to anon, authenticated;
drop policy if exists shop_services_read on public.shop_services;
create policy shop_services_read on public.shop_services for select to anon, authenticated using (true);

create or replace function public.set_shop_service_price(p_key text, p_price bigint)
returns bigint language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not (is_admin_user(auth.uid()) or is_president(auth.uid())) then
    raise exception 'forbidden';
  end if;
  if p_price < 1 or p_price > 100000 then raise exception 'invalid_amount'; end if;
  update shop_services set price = p_price where key = p_key;
  if not found then raise exception 'invalid_amount'; end if;
  return p_price;
end $$;
grant execute on function public.set_shop_service_price(text, bigint) to authenticated;

-- Services can be requested more than once.
alter table public.shop_purchases add column if not exists id bigint generated always as identity;
alter table public.shop_purchases drop constraint if exists shop_purchases_pkey;

create or replace function public.buy_shop_item(p_key text, p_price bigint, p_title text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_price bigint; v_balance bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  select price into v_price from shop_services where key = p_key;
  if v_price is null then raise exception 'invalid_amount'; end if;
  update wallets set balance = balance - v_price, updated_at = now()
    where user_id = v_uid and balance >= v_price returning balance into v_balance;
  if v_balance is null then raise exception 'insufficient_funds'; end if;
  insert into shop_purchases (user_id, item_key, price) values (v_uid, p_key, v_price);
  insert into transactions (from_user, amount, kind, note, created_by)
  values (v_uid, v_price, 'adjustment', 'shop:' || p_key, v_uid);
  return v_balance;
end $$;
grant execute on function public.buy_shop_item(text, bigint, text) to authenticated;
