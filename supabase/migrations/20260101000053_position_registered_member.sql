-- منصب المملكة لعضو مسجل فعلًا بيوزره الحالي بس.
-- أي اسم عشوائي أو لقب قديم يترفض، والشاغلين الوهميين اللي اتخزنوا
-- قبل كده من غير حساب يتمسحوا.

delete from public.guild_positions gp
where gp.user_id is null
  and not exists (
    select 1 from public.profiles p
    where lower(p.username) = lower(gp.holder_name)
  );

do $$
declare v_def text := pg_get_functiondef('public.set_guild_position(text,text,text,boolean,boolean)'::regprocedure);
begin
  if position('member_not_registered' in v_def) = 0 then
    v_def := replace(v_def,
      'declare v_user uuid; v_had_founder boolean;',
      'declare v_user uuid; v_username text; v_had_founder boolean;');
    v_def := replace(v_def,
      'select id into v_user from profiles' || chr(10)
        || '  where username = trim(p_holder_name) or anime_nickname = trim(p_holder_name) limit 1;',
      'select id, username into v_user, v_username from profiles' || chr(10)
        || '  where lower(username) = lower(trim(p_holder_name)) limit 1;' || chr(10)
        || '  if not p_remove and v_user is null then raise exception ''member_not_registered''; end if;');
    v_def := replace(v_def,
      'values (p_guild_slug, p_position_key, trim(p_holder_name), v_user)',
      'values (p_guild_slug, p_position_key, coalesce(v_username, trim(p_holder_name)), v_user)');
    if position('member_not_registered' in v_def) = 0
       or position('v_username' in v_def) = 0 then
      raise exception 'set_guild_position not patched';
    end if;
    execute v_def;
  end if;
end $$;
