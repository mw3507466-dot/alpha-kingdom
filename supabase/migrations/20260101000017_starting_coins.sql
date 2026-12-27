-- Every new account starts with 500 coins.
do $$
begin
  -- top up once only, not on every re-run
  if (select column_default from information_schema.columns where table_schema = 'public'
      and table_name = 'wallets' and column_name = 'balance') not like '500%' then
    update public.wallets set balance = 500, updated_at = now() where balance < 500;
    alter table public.wallets alter column balance set default 500;
  end if;
end $$;
