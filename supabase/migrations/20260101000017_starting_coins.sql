-- Every new account starts with 500 coins.
alter table public.wallets alter column balance set default 500;

-- Accounts created before this change get topped up to the starting amount.
update public.wallets
set balance = 500, updated_at = now()
where balance < 500;
