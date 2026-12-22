-- Paygrid bank transfers: orders on the "paygrid" rail and their Paygrid reference (NLG-<order id>).
-- Safe to run more than once.
alter table orders add column if not exists paygrid_reference text;
create unique index if not exists orders_paygrid_reference_key on orders (paygrid_reference) where paygrid_reference is not null;

-- Allow the new rail. NOT VALID: older rows aren't re-checked, only new ones.
alter table orders drop constraint if exists orders_payment_provider_chk;
alter table orders add constraint orders_payment_provider_chk
  check (payment_provider in ('stripe', 'paystack', 'flutterwave', 'wallet', 'paygrid')) not valid;
