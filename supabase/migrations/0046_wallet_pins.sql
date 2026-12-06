-- Customer wallet PIN: a 4-digit PIN that confirms every wallet purchase.
-- Stored only as a salted scrypt hash. Locked for 15 minutes after 5 wrong tries.
create table if not exists wallet_pins (
  email text primary key,
  pin_hash text not null,
  pin_salt text not null,
  wrong_tries int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table wallet_pins enable row level security;
-- No policies: only the server (service role) reads or writes this table.
