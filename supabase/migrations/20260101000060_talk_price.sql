-- كل صاحب لقب يحط رقمه وسعره بنفسه، أو يخليها مجانية.
alter table public.profiles
  add column if not exists talk_price bigint not null default 5000
  check (talk_price between 0 and 1000000);

create or replace function public.set_my_talk(p_contact text, p_price bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_price is null or p_price < 0 or p_price > 1000000 then
    raise exception 'invalid_price';
  end if;
  update public.profiles
  set contact = nullif(trim(coalesce(p_contact, '')), ''),
      talk_price = p_price
  where id = v_uid;
end $$;
revoke execute on function public.set_my_talk(text, bigint) from public, anon;
grant execute on function public.set_my_talk(text, bigint) to authenticated;

drop function if exists public.get_leadership();
create function public.get_leadership()
returns table (
  role_key text, name_en text, name_ar text, level smallint,
  user_id uuid, username text, anime_nickname text, contact text,
  has_contact boolean, talk_price bigint
)
language sql stable security definer set search_path = public as $$
  select r.key, r.name_en, r.name_ar, r.level, p.id, p.username, p.anime_nickname,
         case when r.key in ('founder', 'president', 'vice_founder')
              then nullif(trim(coalesce(p.contact, '')), '') end,
         nullif(trim(coalesce(p.contact, '')), '') is not null,
         coalesce(p.talk_price, 5000)
  from roles r
  left join user_roles ur on ur.role_id = r.id
  left join profiles p on p.id = ur.user_id and p.status <> 'banned'
  order by r.level, p.anime_nickname;
$$;
revoke execute on function public.get_leadership() from public;
grant execute on function public.get_leadership() to anon, authenticated;

-- التحدث بسعر صاحب اللقب: صفر يعني مجاني من غير خصم.
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.talk_to_leader(uuid)'::regprocedure);
  v_def := replace(v_def, 'v_balance bigint;', 'v_balance bigint; v_price bigint;');
  v_def := replace(v_def,
    'select nullif(trim(coalesce(contact, '''')), '''') into v_contact',
    'select nullif(trim(coalesce(contact, '''')), ''''), coalesce(talk_price, 5000) into v_contact, v_price');
  v_def := replace(v_def,
    'if v_balance is null or v_balance < 5000 then',
    'if v_price > 0 and (v_balance is null or v_balance < v_price) then');
  v_def := replace(v_def,
    'update wallets set balance = balance - 5000, updated_at = now() where user_id = v_uid;',
    'if v_price > 0 then update wallets set balance = balance - v_price, updated_at = now() where user_id = v_uid; end if;');
  v_def := replace(v_def, 'values (v_uid, 5000,', 'values (v_uid, v_price,');
  v_def := replace(v_def, '''price'', 5000', '''price'', v_price');
  if position('v_price' in v_def) = 0 then raise exception 'talk price not patched'; end if;
  execute v_def;
end $$;
