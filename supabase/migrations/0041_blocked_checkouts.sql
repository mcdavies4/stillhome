-- Checkouts turned away because the bills wallet could not cover the order.
-- Nothing is charged for these. Saved so the team can follow the customer up.
-- Written and read by the server only (service role); RLS on with no policies, like the other money tables.
create table if not exists public.blocked_checkouts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text,
  phone text,
  biller_name text,
  item_code text,
  identifier text,
  amount_ngn numeric not null,
  wallet_balance_ngn numeric,
  provider text,
  followed_up boolean not null default false
);
create index if not exists blocked_checkouts_created_idx on public.blocked_checkouts (created_at desc);
alter table public.blocked_checkouts enable row level security;
