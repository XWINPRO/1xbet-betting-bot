-- =====================================================================
-- Paiement en ligne autorisé boutique par boutique.
--
-- Tant que les paiements ne sont pas versés directement aux vendeurs
-- (Notch Pay Sync), l'argent des paiements en ligne arrive sur le compte
-- de la plateforme. Seules les boutiques autorisées par un administrateur
-- peuvent donc encaisser en ligne ; les autres gardent le paiement à la
-- livraison et Orange Money / MTN MoMo confirmés à la main.
-- =====================================================================

alter table public.stores
  add column if not exists online_payments_allowed boolean not null default false;

comment on column public.stores.online_payments_allowed is
  'Paiement Mobile Money en ligne autorisé pour cette boutique (réglé par un administrateur).';

-- Le propriétaire ne peut pas modifier ce réglage lui-même : la colonne n'est
-- pas dans les droits UPDATE par colonne accordés à « authenticated ».

-- 1. Réglage par l'administrateur
create or replace function public.admin_set_store_online_payments(p_store_id uuid, p_allowed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.stores set online_payments_allowed = coalesce(p_allowed, false) where id = p_store_id;
  if not found then raise exception 'not_found'; end if;
  perform public.log_activity(
    case when p_allowed then 'admin.store_online_payments_on' else 'admin.store_online_payments_off' end,
    p_store_id, 'store', p_store_id::text, '{}'::jsonb);
end $$;

revoke all on function public.admin_set_store_online_payments(uuid, boolean) from public, anon;
grant execute on function public.admin_set_store_online_payments(uuid, boolean) to authenticated;

-- 2. Le serveur refuse de lancer un paiement en ligne pour une boutique non autorisée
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
declare
  v_allowed boolean;
begin
  perform public._require_payments_secret(p_secret);
  select s.online_payments_allowed into v_allowed
  from public.orders o
  join public.stores s on s.id = o.store_id
  where o.tracking_token = p_tracking_token;
  if not coalesce(v_allowed, false) then
    raise exception 'online_payment_not_allowed';
  end if;
  return public.create_online_payment(p_tracking_token, p_provider, p_method, p_payer_phone);
end $$;

revoke all on function public.server_create_online_payment(text, text, text, public.payment_method, text) from public;
grant execute on function public.server_create_online_payment(text, text, text, public.payment_method, text) to anon, authenticated, service_role;
