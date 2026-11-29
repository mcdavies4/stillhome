-- 0037: Wallet ledger. Every change to a customer's Nolgic wallet balance is one row here.
-- Balance = sum of credits minus sum of debits. reference is unique, so a repeated webhook
-- can never credit the same deposit twice. Not applied until approved. Safe to run more than once.

create table if not exists public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  kind text not null check (kind in ('credit','debit')),
  amount_ngn integer not null check (amount_ngn > 0),
  reference text not null unique,      -- e.g. flw-<transaction id> for a deposit; order id for a debit
  note text,
  created_at timestamptz not null default now()
);

create index if not exists wallet_ledger_email_idx on public.wallet_ledger (email);

alter table public.wallet_ledger enable row level security;
-- No policies: only the server (service role) reads or writes this table.
