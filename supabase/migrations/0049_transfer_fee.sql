-- Flat fee a customer pays to settle an order by bank transfer (Paygrid). Part of what they transfer.
alter table orders add column if not exists transfer_fee_ngn numeric not null default 0;
