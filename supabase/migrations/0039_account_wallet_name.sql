-- 0039: Store the account holder's name on the wallet so the account page can show it.
-- Only the name the customer typed at sign-up is kept here. The BVN and NIN are never stored.
alter table public.account_wallets add column if not exists account_name text;
