-- =====================================================================
-- Paiement en ligne — accès réservé au serveur du site
-- Migration 3/3, à appliquer après 02.
--
-- Le site n'utilise pas la clé service_role. Les fonctions de paiement
-- (create_online_payment, confirm_online_payment) restent fermées au
-- public ; le serveur Next.js les appelle à travers les fonctions
-- server_* ci-dessous, protégées par un secret (PAYMENTS_SERVER_SECRET)
-- dont seule l'empreinte SHA-256 est stockée en base.
-- =====================================================================

-- Référence du paiement chez l'agrégateur (ex. Notch Pay « trx.… »)
alter table public.transactions
  add column if not exists external_reference text;
create index if not exists transactions_external_reference_idx
  on public.transactions (provider, external_reference) where external_reference is not null;

-- Empreintes des secrets serveur (aucune politique RLS : illisible depuis l'API)
create table if not exists public.server_secrets (
  name text primary key,
  secret_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.server_secrets enable row level security;
revoke all on table public.server_secrets from public, anon, authenticated;

create or replace function public._server_secret_ok(p_name text, p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(char_length(p_secret) >= 32, false)
     and exists (select 1 from public.server_secrets
                 where name = p_name and secret_hash = public._hash_token(p_secret))
$$;

create or replace function public._require_payments_secret(p_secret text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public._server_secret_ok('payments', p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

-- Retrouve un paiement à partir de NOTRE référence (PAY-…) ou de celle de l'agrégateur
create or replace function public._find_online_payment(p_any_reference text)
returns public.transactions
language sql
stable
security definer
set search_path = ''
as $$
  select t.* from public.transactions t
  where t.provider <> 'manual'
    and (t.provider_reference = p_any_reference or t.external_reference = p_any_reference)
  order by t.created_at desc
  limit 1
$$;


-- 1. Démarrer un paiement
create or replace function public.server_create_online_payment(
  p_secret text,
  p_tracking_token text,
  p_provider text,
  p_method public.payment_method,
  p_payer_phone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_payments_secret(p_secret);
  return public.create_online_payment(p_tracking_token, p_provider, p_method, p_payer_phone);
end $$;

-- 2. Enregistrer la référence renvoyée par l'agrégateur
create or replace function public.server_set_payment_external_reference(
  p_secret text,
  p_reference text,
  p_external_reference text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_payments_secret(p_secret);
  if coalesce(btrim(p_external_reference), '') = '' then return; end if;
  update public.transactions
  set external_reference = left(btrim(p_external_reference), 120)
  where provider_reference = p_reference and provider <> 'manual';
end $$;

-- 3. Lire un paiement (pour le vérifier auprès de l'agrégateur)
create or replace function public.server_get_online_payment(p_secret text, p_any_reference text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t public.transactions%rowtype;
begin
  perform public._require_payments_secret(p_secret);
  t := public._find_online_payment(p_any_reference);
  if t.id is null then return null; end if;
  return jsonb_build_object(
    'reference', t.provider_reference,
    'external_reference', t.external_reference,
    'provider', t.provider,
    'amount', t.amount,
    'currency', t.currency,
    'status', t.status,
    'created_at', t.created_at,
    'tracking_token', (select o.tracking_token from public.orders o where o.id = t.order_id)
  );
end $$;

-- 4. Le dernier paiement en ligne en attente d'une commande (vérification depuis la page de suivi)
create or replace function public.server_latest_online_payment(p_secret text, p_tracking_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t public.transactions%rowtype;
begin
  perform public._require_payments_secret(p_secret);
  select tx.* into t
  from public.transactions tx
  join public.orders o on o.id = tx.order_id
  where o.tracking_token = p_tracking_token
    and tx.provider <> 'manual'
    and tx.status in ('pending', 'cancelled', 'failed')
    and tx.created_at > now() - interval '2 hours'
  order by tx.created_at desc
  limit 1;
  if t.id is null then return null; end if;
  return jsonb_build_object(
    'reference', t.provider_reference,
    'external_reference', t.external_reference,
    'provider', t.provider,
    'amount', t.amount,
    'status', t.status,
    'created_at', t.created_at
  );
end $$;

-- 5. Confirmer (ou marquer en échec) après vérification auprès de l'agrégateur
create or replace function public.server_confirm_online_payment(
  p_secret text,
  p_any_reference text,
  p_succeeded boolean,
  p_amount numeric default null,
  p_provider_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.transactions%rowtype;
begin
  perform public._require_payments_secret(p_secret);
  t := public._find_online_payment(p_any_reference);
  if t.id is null then raise exception 'not_found'; end if;
  return public.confirm_online_payment(t.provider_reference, p_succeeded, p_amount,
                                       coalesce(p_provider_reference, t.external_reference));
end $$;


-- Droits : fonctions internes fermées, fonctions server_* ouvertes mais protégées par le secret
revoke all on function public._server_secret_ok(text, text) from public, anon, authenticated;
revoke all on function public._require_payments_secret(text) from public, anon, authenticated;
revoke all on function public._find_online_payment(text) from public, anon, authenticated;

revoke all on function public.server_create_online_payment(text, text, text, public.payment_method, text) from public;
revoke all on function public.server_set_payment_external_reference(text, text, text) from public;
revoke all on function public.server_get_online_payment(text, text) from public;
revoke all on function public.server_latest_online_payment(text, text) from public;
revoke all on function public.server_confirm_online_payment(text, text, boolean, numeric, text) from public;

grant execute on function public.server_create_online_payment(text, text, text, public.payment_method, text) to anon, authenticated, service_role;
grant execute on function public.server_set_payment_external_reference(text, text, text) to anon, authenticated, service_role;
grant execute on function public.server_get_online_payment(text, text) to anon, authenticated, service_role;
grant execute on function public.server_latest_online_payment(text, text) to anon, authenticated, service_role;
grant execute on function public.server_confirm_online_payment(text, text, boolean, numeric, text) to anon, authenticated, service_role;
