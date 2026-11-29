-- 0036: Flutterwave wallet per Nolgic account. Stores only Flutterwave's reference and the account number.
-- The BVN or NIN is sent to Flutterwave at sign-up and is never stored here.
-- Not applied to production until approved. Safe to run more than once.

create table if not exists public.account_wallets (
  email text primary key,               -- lowercased account email (same key as account_saved)
  account_reference text not null,      -- Flutterwave payout subaccount reference
  account_number text not null,         -- NGN account number the customer funds
  bank_name text,
  created_at timestamptz not null default now()
);

alter table public.account_wallets enable row level security;
-- No policies: only the server (service role) reads or writes this table.
