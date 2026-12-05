-- Editable price rules (percentage with a naira floor and ceiling). Missing rows use the built-in defaults.
create table if not exists pricing_settings (
  key text primary key,
  pct numeric not null default 0,
  min_ngn numeric not null default 0,
  max_ngn numeric not null default 0,
  updated_at timestamptz not null default now()
);
