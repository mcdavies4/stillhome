-- Last wallet balance each provider reported. Legitdataway has no balance endpoint, so its purchase replies fill this in.
create table if not exists provider_balances (
  provider text primary key,
  balance numeric not null,
  currency text not null default 'NGN',
  source text,
  updated_at timestamptz not null default now()
);
