-- 0040: Family wallet. A sponsor sends part of their own wallet balance to a dependant's wallet, within a monthly cap
-- the sponsor sets. Money never leaves Nolgic: a transfer is one debit (sponsor) and one credit (dependant) in wallet_ledger.
-- Not applied until approved. Safe to run more than once.

create table if not exists public.family_links (
  id uuid primary key default gen_random_uuid(),
  sponsor_email text not null,
  dependant_email text not null,
  status text not null default 'invited' check (status in ('invited','active','paused','removed')),
  monthly_cap_ngn integer not null check (monthly_cap_ngn > 0),
  invite_hash text,                -- sha256 of the invite token; the token itself is only in the email
  invite_expires_at timestamptz,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  check (sponsor_email <> dependant_email)
);

-- One live link per sponsor and dependant pair. A removed link can be invited again.
create unique index if not exists family_links_live_pair
  on public.family_links (sponsor_email, dependant_email) where status <> 'removed';
create index if not exists family_links_dependant_idx on public.family_links (dependant_email);

create table if not exists public.family_transfers (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.family_links (id),
  amount_ngn integer not null check (amount_ngn > 0),
  reference text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists family_transfers_link_idx on public.family_transfers (link_id, created_at);

alter table public.family_links enable row level security;
alter table public.family_transfers enable row level security;
-- No policies: only the server (service role) reads or writes these tables.

-- Moves money from a sponsor's wallet to a dependant's wallet. Locks both wallets (in a fixed order, so two
-- transfers can't deadlock), then checks duplicate, cap and balance before writing anything.
-- Returns 'ok', 'duplicate', 'insufficient' or 'cap'. Nothing is written unless it returns 'ok'.
create or replace function public.family_transfer(
  p_link_id uuid, p_sponsor text, p_dependant text, p_amount integer, p_reference text,
  p_cap integer, p_month_start timestamptz, p_note text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
  v_sent integer;
  v_first text;
  v_second text;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'transfer amount must be positive';
  end if;

  v_first := least(p_sponsor, p_dependant);
  v_second := greatest(p_sponsor, p_dependant);
  perform pg_advisory_xact_lock(hashtext('wallet:' || v_first));
  perform pg_advisory_xact_lock(hashtext('wallet:' || v_second));

  if exists (select 1 from public.wallet_ledger where reference = p_reference || '-out')
     or exists (select 1 from public.family_transfers where reference = p_reference) then
    return 'duplicate';
  end if;

  select coalesce(sum(amount_ngn), 0)::integer into v_sent
    from public.family_transfers
   where link_id = p_link_id and created_at >= p_month_start;
  if v_sent + p_amount > p_cap then
    return 'cap';
  end if;

  select coalesce(sum(case when kind = 'credit' then amount_ngn else -amount_ngn end), 0)::integer into v_balance
    from public.wallet_ledger where email = p_sponsor;
  if v_balance < p_amount then
    return 'insufficient';
  end if;

  insert into public.wallet_ledger (email, kind, amount_ngn, reference, note)
  values (p_sponsor, 'debit', p_amount, p_reference || '-out', p_note);
  insert into public.wallet_ledger (email, kind, amount_ngn, reference, note)
  values (p_dependant, 'credit', p_amount, p_reference || '-in', p_note);
  insert into public.family_transfers (link_id, amount_ngn, reference)
  values (p_link_id, p_amount, p_reference);
  return 'ok';
end;
$$;

revoke all on function public.family_transfer(uuid, text, text, integer, text, integer, timestamptz, text) from public, anon, authenticated;
