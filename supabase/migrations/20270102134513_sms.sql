create table public.sms_senders (
  id uuid primary key default gen_random_uuid(),
  email text not null, sender text not null, use_case text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(), unique (email, sender));
create table public.sms_batches (
  id uuid primary key, email text not null, sender text not null, message text not null,
  recipients jsonb not null, parts int not null, total_ngn int not null,
  sent int not null default 0, failed int not null default 0, unknown int not null default 0,
  refunded_ngn int not null default 0, status text not null default 'new',
  results jsonb not null default '[]', created_at timestamptz not null default now());
alter table public.sms_senders enable row level security;
alter table public.sms_batches enable row level security;
