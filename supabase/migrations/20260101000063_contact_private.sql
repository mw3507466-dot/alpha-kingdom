-- الرقم ما يظهرش لحد ببلاش: صاحب الحساب بس يشوف رقمه، وغيره بعد الدفع.
do $$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.get_leadership()'::regprocedure);
  v_def := replace(v_def,
    'case when auth.uid() is not null and r.key in (''founder'', ''president'', ''vice_founder'')',
    'case when auth.uid() = p.id');
  if position('auth.uid() = p.id' in v_def) = 0 then
    raise exception 'leadership contact not patched';
  end if;
  execute v_def;
end $$;
revoke select (contact) on public.profiles from anon, authenticated;
