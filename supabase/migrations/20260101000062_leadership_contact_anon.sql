-- رقم المبرمجين ما يظهرش للزائر، للمستخدم المسجل بس.
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.get_leadership()'::regprocedure);
  v_def := replace(v_def,
    'case when r.key in (''founder'', ''president'', ''vice_founder'')',
    'case when auth.uid() is not null and r.key in (''founder'', ''president'', ''vice_founder'')');
  if position('auth.uid() is not null' in v_def) = 0 then
    raise exception 'leadership contact not patched';
  end if;
  execute v_def;
end $$;
