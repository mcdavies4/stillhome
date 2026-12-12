-- Push devices: one row per app install that agreed to notifications.
-- Holds an Expo push token and the customer's email. Only the server (service role) reads or writes it.
create table if not exists push_devices (
  token text primary key,
  email text,
  platform text not null default 'android',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_devices_email_idx on push_devices (email);
alter table push_devices enable row level security;
-- No policies: only the server (service role) reads or writes this table.
