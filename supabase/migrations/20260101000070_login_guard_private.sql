-- login_guard بترجع إيميل، والموقع مش بيستخدمها.
-- نقفل نداءها على الزائر والعضو، وتفضل لخدمة الخادم بس.
do $$
begin
  if to_regprocedure('public.login_guard(text)') is not null then
    execute 'revoke execute on function public.login_guard(text) from public, anon, authenticated';
  end if;
end $$;
