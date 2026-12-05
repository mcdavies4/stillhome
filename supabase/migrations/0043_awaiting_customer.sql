-- A paid TV renewal whose decoder balance moved while the customer was paying waits for the customer's choice.
alter type order_status add value if not exists 'awaiting_customer';
