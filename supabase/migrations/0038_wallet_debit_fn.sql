-- 0038: Debit a wallet atomically. Locks the customer's ledger for the length of the transaction, so two
-- payments at the same moment can't both see the same balance and overdraw it.
-- Returns 'debited', 'duplicate' (this reference already debited), or 'insufficient'.
create or replace function public.wallet_debit(p_email text, p_amount integer, p_reference text, p_note text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'debit amount must be positive';
  end if;
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_email));
  if exists (select 1 from public.wallet_ledger where reference = p_reference) then
    return 'duplicate';
  end if;
  select coalesce(sum(case when kind = 'credit' then amount_ngn else -amount_ngn end), 0)::integer
    into v_balance
    from public.wallet_ledger
   where email = p_email;
  if v_balance < p_amount then
    return 'insufficient';
  end if;
  insert into public.wallet_ledger (email, kind, amount_ngn, reference, note)
  values (p_email, 'debit', p_amount, p_reference, p_note);
  return 'debited';
end;
$$;

revoke all on function public.wallet_debit(text, integer, text, text) from public, anon, authenticated;
