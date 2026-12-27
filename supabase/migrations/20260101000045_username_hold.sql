-- تغيير اليوزر: مرة كل 10 أيام، والاسم القديم يتحجز لصاحبه يوم واحد
-- يقدر يرجع له فيه، وبعد اليوم يتفتح لغيره. الدخول باليوزر الحالي بس.
-- يتنفذ مرة واحدة بعد 0044، وقبل رفع كود الدخول الجديد.

alter table public.profiles
  add column if not exists username_changed_at timestamptz;

create table if not exists public.username_holds (
  username_lower text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  held_until timestamptz not null
);
alter table public.username_holds enable row level security;
revoke all on public.username_holds from public, anon, authenticated;

-- صفوف الدخول اللي مش مطابقة لليوزر الحالي دي أسماء قديمة، تتمسح عشان
-- القديم ما يفتحش الحساب. والبريد الحقيقي ما يتخزنش هنا أصلًا.
delete from public.username_logins ul
where ul.login_email not like '%@alpha-kingdom.app'
   or not exists (
     select 1 from public.profiles p
     where p.id = ul.user_id and lower(p.username) = ul.username_lower
   );

-- كل حساب حالي بريده داخلي يتربط بيوزره الحالي، عشان الدخول بالاسم
-- يفضل شغال بعد ما الكود يبطل يولّد البريد من الاسم.
insert into public.username_logins (username_lower, user_id, login_email)
select lower(p.username), p.id, u.email
from public.profiles p
join auth.users u on u.id = p.id
where u.email like '%@alpha-kingdom.app'
on conflict (username_lower) do nothing;

-- الاسم متاح لو مش مستخدم ومش محجوز حجز ساري لحد.
create or replace function public.is_username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
           select 1 from profiles
           where lower(username) = lower(trim(coalesce(p_username, '')))
         )
     and not exists (
           select 1 from username_holds
           where username_lower = lower(trim(coalesce(p_username, '')))
             and held_until > now()
         );
$$;
revoke execute on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- نفس منطق التسجيل الحالي بالحرف، بس الحساب الجديد يتربط بيوزره
-- من أول لحظة، والاسم المحجوز لغيره ما يتسجلش.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_username text := regexp_replace(trim(coalesce(new.raw_user_meta_data->>'username', '')), '\s+', ' ', 'g');
  v_nick text := coalesce(nullif(trim(new.raw_user_meta_data->>'anime_nickname'), ''), left(trim(new.raw_user_meta_data->>'username'), 40), '');
  v_slug text := lower(trim(coalesce(new.raw_user_meta_data->>'guild_slug', '')));
  v_guild uuid;
  v_lang text := coalesce(new.raw_user_meta_data->>'language', 'ar');
  v_rank uuid;
begin
  if char_length(v_username) < 2 or char_length(v_username) > 40
     or v_username ~ '[[:cntrl:]]' then raise exception 'invalid_username'; end if;
  if char_length(v_nick) < 1 or char_length(v_nick) > 40 then raise exception 'invalid_nickname'; end if;
  if exists (select 1 from profiles where lower(username) = lower(v_username)) then raise exception 'username_taken'; end if;
  if exists (select 1 from username_holds
             where username_lower = lower(v_username) and held_until > now()) then
    raise exception 'username_held';
  end if;
  if v_lang not in ('ar','en') then v_lang := 'ar'; end if;
  begin v_guild := (new.raw_user_meta_data->>'guild_id')::uuid; exception when others then v_guild := null; end;
  if v_guild is not null and not exists (select 1 from guilds where id = v_guild and not is_archived) then
    v_guild := null;
  end if;
  if v_guild is null and v_slug ~ '^[a-z0-9-]{2,40}$' then
    select id into v_guild from guilds where slug = v_slug and not is_archived;
  end if;
  select id into v_rank from rank_definitions where level = 1;
  insert into profiles (id, username, anime_nickname, guild_id, pending_guild_slug, rank_id, language)
  values (new.id, v_username, v_nick, v_guild,
          case when v_guild is null and v_slug ~ '^[a-z0-9-]{2,40}$' then v_slug end,
          v_rank, v_lang);
  insert into wallets (user_id) values (new.id);
  if new.email like '%@alpha-kingdom.app' then
    insert into username_logins (username_lower, user_id, login_email)
    values (lower(v_username), new.id, new.email);
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- تغيير الاسم يحدّث اسم صاحب المنصب، والصلاحية تفضل مع الحساب.
-- الجديد هنا: مرة كل 10 أيام، والقديم يتحجز يوم لصاحبه بس.
create or replace function public.change_username(p_new text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_new text := trim(coalesce(p_new, ''));
  v_old text;
  v_changed timestamptz;
  v_email text;
  v_returning boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  v_new := regexp_replace(v_new, '\s+', ' ', 'g');
  if char_length(v_new) < 2 or char_length(v_new) > 40
     or v_new ~ '[\x00-\x1F\x7F-\x9F]' then
    raise exception 'invalid_username';
  end if;
  select username, username_changed_at into v_old, v_changed
  from profiles where id = v_uid;
  if v_old is null then raise exception 'not_authenticated'; end if;

  -- نفس الاسم بزخرفة أو حالة حروف مختلفة: مش تغيير فعلي.
  if lower(v_new) = lower(v_old) then
    update profiles set username = v_new where id = v_uid;
    update guild_positions set holder_name = v_new where user_id = v_uid;
    return v_new;
  end if;

  delete from username_holds where held_until <= now();

  -- الرجوع لاسم محجوز له هو مسموح في أي وقت جوه يوم الحجز.
  v_returning := exists (
    select 1 from username_holds
    where username_lower = lower(v_new) and user_id = v_uid and held_until > now()
  );
  if not v_returning and v_changed is not null
     and v_changed > now() - interval '10 days' then
    raise exception 'username_change_too_soon';
  end if;
  if exists (select 1 from profiles where lower(username) = lower(v_new) and id <> v_uid) then
    raise exception 'username_taken';
  end if;
  if exists (select 1 from username_holds
             where username_lower = lower(v_new) and user_id <> v_uid
               and held_until > now()) then
    raise exception 'username_held';
  end if;

  select email into v_email from auth.users where id = v_uid;
  if v_email is null then raise exception 'not_authenticated'; end if;

  delete from username_logins where user_id = v_uid;
  if v_email like '%@alpha-kingdom.app' then
    insert into username_logins (username_lower, user_id, login_email)
    values (lower(v_new), v_uid, v_email);
  end if;

  -- حجز الاسم الجديد بيخلص لو كان بتاعه، والاسم اللي سابه يتحجز يوم.
  delete from username_holds
  where username_lower = lower(v_new) and user_id = v_uid;
  insert into username_holds (username_lower, user_id, held_until)
  values (lower(v_old), v_uid, now() + interval '1 day')
  on conflict (username_lower) do update
    set user_id = excluded.user_id, held_until = excluded.held_until
    where username_holds.held_until <= now()
       or username_holds.user_id = excluded.user_id;

  update profiles
  set username = v_new, username_changed_at = now()
  where id = v_uid;
  update guild_positions set holder_name = v_new where user_id = v_uid;
  return v_new;
end $$;
revoke execute on function public.change_username(text) from public, anon;
grant execute on function public.change_username(text) to authenticated;
