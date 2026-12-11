-- =====================================================================
-- Migration 4 : réglages vendeur modifiables + précommande sans passerelle
-- - Le propriétaire peut modifier l'acompte, le délai de paiement et la règle
--   de précommande depuis « Boutique en ligne » (privilèges par colonne).
-- - Précommande : seul le paiement à la livraison est refusé ; un paiement
--   Mobile Money déclaré manuellement reste possible quand aucune passerelle
--   n'est configurée.
-- =====================================================================

grant update (deposit_percent, preorder_requires_payment, payment_window_minutes) on public.stores to authenticated;

create or replace function public.place_storefront_order(p_store_slug text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_store public.stores%rowtype;
  v_name text := left(trim(coalesce(p_payload #>> '{customer,name}', '')), 120);
  v_phone text := public.normalize_phone(p_payload #>> '{customer,phone}');
  v_mode text := coalesce(nullif(p_payload ->> 'delivery_mode', ''), 'delivery');
  v_address text := nullif(left(trim(coalesce(p_payload #>> '{customer,address}', '')), 300), '');
  v_lat double precision := nullif(p_payload #>> '{customer,lat}', '')::double precision;
  v_lng double precision := nullif(p_payload #>> '{customer,lng}', '')::double precision;
  v_method public.payment_method := coalesce(nullif(p_payload ->> 'payment_method', ''), 'cash_on_delivery')::public.payment_method;
  v_plan text := nullif(p_payload ->> 'payment_plan', '');
  v_online boolean;
  v_customer uuid;
  v_order uuid;
  v_ref text;
  v_token text;
  v_subtotal numeric;
  v_total numeric;
  v_deposit numeric := 0;
  v_due_now numeric := 0;
  v_due_at timestamptz;
  v_preorder boolean;
begin
  select * into v_store from public.stores
  where slug = lower(coalesce(p_store_slug, '')) and is_published and status = 'active';
  if not found then raise exception 'store_unavailable'; end if;

  if char_length(v_name) < 2 then raise exception 'invalid_name'; end if;
  if not public.is_valid_phone(v_phone) then raise exception 'invalid_phone'; end if;
  if v_mode not in ('delivery', 'pickup') then raise exception 'invalid_delivery_mode'; end if;
  if v_mode = 'delivery' and v_address is null then raise exception 'address_required'; end if;
  if not (v_method = any (v_store.accepted_payment_methods)) then raise exception 'payment_method_not_accepted'; end if;
  if (v_lat is null) <> (v_lng is null)
     or (v_lat is not null and (v_lat not between -90 and 90 or v_lng not between -180 and 180)) then
    raise exception 'invalid_coordinates';
  end if;

  -- Nouvelles règles de paiement (seulement si le front envoie payment_plan)
  if v_plan is not null then
    if v_plan not in ('on_delivery', 'full', 'deposit') then raise exception 'invalid_payment_plan'; end if;
    if v_plan = 'on_delivery' and v_method <> 'cash_on_delivery' then raise exception 'payment_plan_method_mismatch'; end if;
    if v_plan in ('full', 'deposit') and v_method not in ('orange_money', 'mtn_momo') then
      raise exception 'payment_plan_method_mismatch';
    end if;
    if v_plan = 'deposit' and v_store.deposit_percent is null then raise exception 'deposit_not_offered'; end if;
  end if;
  v_online := coalesce(v_plan in ('full', 'deposit'), false);

  if (select count(*) from public.orders
      where store_id = v_store.id and customer_phone = v_phone and created_at > now() - interval '15 minutes') >= 5 then
    raise exception 'too_many_requests';
  end if;
  -- Un même numéro ne peut pas bloquer du stock avec plus de 3 commandes non payées
  if v_online and (select count(*) from public.orders
      where store_id = v_store.id and customer_phone = v_phone and status = 'awaiting_payment') >= 3 then
    raise exception 'too_many_pending_payments';
  end if;

  v_customer := public._upsert_customer(v_store.id, v_name, v_phone,
    case when v_mode = 'delivery' then v_address end, v_lat, v_lng);

  if v_online then
    v_due_at := now() + make_interval(mins => v_store.payment_window_minutes);
  end if;

  insert into public.orders (
    store_id, customer_id, customer_name, customer_phone, source, status, delivery_mode,
    delivery_address, delivery_lat, delivery_lng, delivery_fee, currency, payment_method, instructions,
    payment_plan, payment_due_at
  ) values (
    v_store.id, v_customer, v_name, v_phone, 'storefront',
    case when v_online then 'awaiting_payment'::public.order_status else 'new'::public.order_status end,
    v_mode,
    case when v_mode = 'delivery' then v_address end,
    case when v_mode = 'delivery' then v_lat end,
    case when v_mode = 'delivery' then v_lng end,
    case when v_mode = 'delivery' then v_store.default_delivery_fee else 0 end,
    v_store.currency, v_method,
    nullif(left(trim(coalesce(p_payload ->> 'instructions', '')), 1000), ''),
    coalesce(v_plan, 'on_delivery'), v_due_at
  )
  returning id, reference, tracking_token into v_order, v_ref, v_token;

  -- Vérifie le stock, le décrémente (réservation) et crée les lignes
  perform public._apply_order_items(v_order, v_store.id, p_payload -> 'items', false);

  select exists (
    select 1 from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = v_order and p.sale_mode = 'preorder'
  ) into v_preorder;

  -- Précommande : pas de paiement à la livraison. Un paiement Mobile Money
  -- déclaré manuellement (sans passerelle) reste accepté.
  if v_preorder and v_store.preorder_requires_payment and not v_online and v_method = 'cash_on_delivery' then
    raise exception 'preorder_requires_payment';
  end if;

  select subtotal, total into v_subtotal, v_total from public.orders where id = v_order;

  if v_plan = 'deposit' then
    -- Acompte sur les articles (pas sur la livraison), arrondi à la centaine supérieure
    v_deposit := least(ceil(v_subtotal * v_store.deposit_percent / 100.0 / 100.0) * 100, v_total);
    update public.orders set deposit_amount = v_deposit where id = v_order;
  end if;

  v_due_now := case v_plan when 'full' then v_total when 'deposit' then v_deposit else 0 end;
  if v_online and v_due_now <= 0 then raise exception 'nothing_to_pay'; end if;

  return jsonb_build_object(
    'order_id', v_order,
    'reference', v_ref,
    'total', v_total,
    'currency', v_store.currency,
    'tracking_token', v_token,
    'payment_plan', coalesce(v_plan, 'on_delivery'),
    'amount_due_now', v_due_now,
    'payment_due_at', v_due_at,
    'is_preorder', v_preorder
  );
end $function$;
