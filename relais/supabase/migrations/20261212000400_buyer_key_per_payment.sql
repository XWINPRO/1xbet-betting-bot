-- =====================================================================
-- Clé du client : liée au paiement réellement effectué
-- ---------------------------------------------------------------------
-- La clé remise au navigateur qui lance le paiement ne compte que si ce
-- paiement-là a abouti. Quelqu'un qui a seulement le lien de suivi (le
-- vendeur, par exemple) et lance une demande de paiement sans payer
-- n'obtient donc aucun droit de confirmer la réception.
-- =====================================================================

drop function if exists public.server_add_buyer_key(text, text, text);
drop table if exists public.order_buyer_keys;

create table public.order_buyer_keys (
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  key_hash text not null,
  order_id uuid not null references public.orders(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (transaction_id, key_hash)
);
create index order_buyer_keys_order_idx on public.order_buyer_keys (order_id);
alter table public.order_buyer_keys enable row level security;
revoke all on table public.order_buyer_keys from public, anon, authenticated;

create or replace function public.server_add_buyer_key(p_secret text, p_transaction_id uuid, p_key_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order uuid;
begin
  perform public._require_payments_secret(p_secret);
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_input'; end if;
  select order_id into v_order from public.transactions
  where id = p_transaction_id and provider <> 'manual' and order_id is not null;
  if v_order is null then raise exception 'not_found'; end if;
  insert into public.order_buyer_keys (transaction_id, key_hash, order_id)
  values (p_transaction_id, p_key_hash, v_order)
  on conflict do nothing;
end $$;

create or replace function public._is_order_buyer(p_order_id uuid, p_store_id uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select char_length(coalesce(p_key, '')) >= 32
     and exists (select 1
                 from public.order_buyer_keys k
                 join public.transactions t on t.id = k.transaction_id
                 where k.order_id = p_order_id
                   and k.key_hash = public._hash_token(p_key)
                   and t.status = 'confirmed')
     and not public.is_store_member(p_store_id)
     and not public.is_store_courier(p_store_id)
$$;

revoke all on function public._is_order_buyer(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.server_add_buyer_key(text, uuid, text) from public;
grant execute on function public.server_add_buyer_key(text, uuid, text) to anon, authenticated, service_role;
