-- =====================================================================
-- MonColis Express — V1 « Vente par lien WhatsApp »
-- Migration 2/2 : lien par article, précommande, acompte, paiement
-- Mobile Money, réservation de stock et suivi client dès la commande.
--
-- Projet Supabase : relais-livraison
-- À appliquer APRÈS 01_nouveaux_statuts.sql.
-- Migration additive : aucune table ni colonne n'est supprimée, et
-- place_storefront_order garde son comportement actuel quand le front
-- n'envoie pas "payment_plan".
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Réglages de la boutique
-- ---------------------------------------------------------------------
alter table public.stores
  add column if not exists deposit_percent integer
    check (deposit_percent is null or deposit_percent between 5 and 100),
  add column if not exists preorder_requires_payment boolean not null default true,
  add column if not exists payment_window_minutes integer not null default 15
    check (payment_window_minutes between 5 and 60);

comment on column public.stores.deposit_percent is
  'Pourcentage d''acompte proposé aux clients (null = pas d''acompte proposé).';
comment on column public.stores.preorder_requires_payment is
  'Si vrai, une précommande doit être payée (acompte ou totalité) : pas de paiement à la livraison.';
comment on column public.stores.payment_window_minutes is
  'Temps laissé au client pour payer avant que la commande soit annulée et le stock libéré.';


-- ---------------------------------------------------------------------
-- 2. Produits : code court pour le lien + précommande
-- ---------------------------------------------------------------------
alter table public.products
  add column if not exists share_code text,
  add column if not exists sale_mode text not null default 'in_stock'
    check (sale_mode in ('in_stock', 'preorder')),
  add column if not exists preorder_eta date;

comment on column public.products.share_code is
  'Code court du lien partagé dans WhatsApp, ex. ton-domaine/p/K7M2QXA';
comment on column public.products.sale_mode is 'in_stock = disponible, preorder = précommande';
comment on column public.products.preorder_eta is 'Date d''arrivée estimée du lot (précommande)';

-- Le code est généré par un trigger (SECURITY DEFINER) et pas par un DEFAULT :
-- les vendeurs insèrent leurs produits directement via RLS et n'ont pas le droit
-- d'exécuter public.random_code().
create or replace function public.products_set_share_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Un lien déjà partagé dans un groupe ne doit jamais changer
  if tg_op = 'UPDATE' and old.share_code is not null then
    new.share_code := old.share_code;
    return new;
  end if;
  -- Le code est toujours généré par le serveur (on ignore une valeur envoyée par le front)
  loop
    new.share_code := public.random_code(7);
    exit when not exists (select 1 from public.products where share_code = new.share_code);
  end loop;
  return new;
end $$;

drop trigger if exists products_set_share_code on public.products;
create trigger products_set_share_code
  before insert or update of share_code on public.products
  for each row execute function public.products_set_share_code();

-- Produits déjà existants
update public.products set share_code = null where share_code is null;  -- déclenche le trigger
alter table public.products alter column share_code set not null;
create unique index if not exists products_share_code_key on public.products (share_code);


-- ---------------------------------------------------------------------
-- 3. Commandes : lien de suivi dès la commande, formule de paiement
-- ---------------------------------------------------------------------
alter table public.orders
  add column if not exists tracking_token text,
  add column if not exists payment_plan text not null default 'on_delivery'
    check (payment_plan in ('on_delivery', 'full', 'deposit')),
  add column if not exists deposit_amount numeric not null default 0
    check (deposit_amount >= 0),
  add column if not exists payment_due_at timestamptz;

comment on column public.orders.tracking_token is
  'Jeton du lien de suivi envoyé au client dès la commande (ton-domaine/suivi/<token>).';
comment on column public.orders.payment_plan is
  'on_delivery = paiement à la livraison, full = tout payé en ligne, deposit = acompte en ligne + solde à la livraison';
comment on column public.orders.payment_due_at is
  'Limite pour payer (statut awaiting_payment). Après, la commande est annulée et le stock libéré.';

create or replace function public.orders_set_tracking_token()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tracking_token is null then
    new.tracking_token := public.new_tracking_token();
  end if;
  return new;
end $$;

drop trigger if exists orders_set_tracking_token on public.orders;
create trigger orders_set_tracking_token
  before insert on public.orders
  for each row execute function public.orders_set_tracking_token();

update public.orders set tracking_token = public.new_tracking_token() where tracking_token is null;
alter table public.orders alter column tracking_token set not null;
create unique index if not exists orders_tracking_token_key on public.orders (tracking_token);
create index if not exists orders_awaiting_payment_idx
  on public.orders (payment_due_at) where status = 'awaiting_payment';


-- ---------------------------------------------------------------------
-- 4. Transactions : type de paiement + anti-doublon des webhooks
-- ---------------------------------------------------------------------
alter table public.transactions
  add column if not exists kind text
    check (kind is null or kind in ('full', 'deposit', 'balance')),
  add column if not exists payer_phone text;

create unique index if not exists transactions_provider_reference_key
  on public.transactions (provider, provider_reference)
  where provider_reference is not null and provider <> 'manual';


-- ---------------------------------------------------------------------
-- 5. Statut de paiement : ajoute « partial » (acompte payé)
--    Remplace la fonction existante, seule la règle « partial » est nouvelle.
-- ---------------------------------------------------------------------
create or replace function public._refresh_payment_status(p_order uuid, p_job uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_paid numeric;
  v_pending boolean;
  v_refunded boolean;
  v_total numeric;
  v_status public.payment_status;
begin
  if p_order is not null then
    select total into v_total from public.orders where id = p_order;
    select coalesce(sum(amount) filter (where status = 'confirmed'), 0),
           bool_or(status = 'pending'),
           bool_or(status = 'refunded')
      into v_paid, v_pending, v_refunded
    from public.transactions where order_id = p_order;
    v_status := case
      when v_refunded and v_paid = 0 then 'refunded'
      when v_total > 0 and v_paid >= v_total then 'paid'
      when v_paid > 0 then 'partial'
      when coalesce(v_pending, false) then 'pending'
      else 'unpaid'
    end;
    update public.orders set payment_status = v_status where id = p_order and payment_status <> v_status;
    update public.delivery_jobs set payment_status = v_status
    where order_id = p_order and payment_status <> v_status;
  elsif p_job is not null then
    select price into v_total from public.delivery_jobs where id = p_job;
    select coalesce(sum(amount) filter (where status = 'confirmed'), 0),
           bool_or(status = 'pending'),
           bool_or(status = 'refunded')
      into v_paid, v_pending, v_refunded
    from public.transactions where job_id = p_job and order_id is null;
    v_status := case
      when v_refunded and v_paid = 0 then 'refunded'
      when v_total > 0 and v_paid >= v_total then 'paid'
      when v_paid > 0 then 'partial'
      when coalesce(v_pending, false) then 'pending'
      else 'unpaid'
    end;
    update public.delivery_jobs set payment_status = v_status where id = p_job and payment_status <> v_status;
  end if;
end $function$;


-- ---------------------------------------------------------------------
-- 6. Transitions de statut autorisées (ajoute awaiting_payment et awaiting_arrival)
-- ---------------------------------------------------------------------
create or replace function public.order_transition_allowed(p_from public.order_status, p_to public.order_status)
returns boolean
language sql
immutable
set search_path = ''
as $function$
  select case p_from
    when 'awaiting_payment' then p_to in ('new', 'confirmed', 'awaiting_arrival', 'cancelled')
    when 'new' then p_to in ('confirmed', 'awaiting_arrival', 'preparing', 'ready_for_pickup', 'cancelled', 'delivered')
    when 'confirmed' then p_to in ('awaiting_arrival', 'preparing', 'ready_for_pickup', 'cancelled', 'delivered')
    when 'awaiting_arrival' then p_to in ('confirmed', 'preparing', 'ready_for_pickup', 'cancelled')
    when 'preparing' then p_to in ('ready_for_pickup', 'cancelled', 'delivered')
    when 'ready_for_pickup' then p_to in ('preparing', 'handed_to_courier', 'cancelled', 'delivered')
    when 'handed_to_courier' then p_to in ('in_transit', 'delivered', 'delivery_failed')
    when 'in_transit' then p_to in ('delivered', 'delivery_failed')
    when 'delivery_failed' then p_to in ('ready_for_pickup', 'cancelled', 'delivered')
    else false
  end
$function$;


-- ---------------------------------------------------------------------
-- 7. Commande depuis le lien (remplace place_storefront_order)
--
--    Nouveau champ facultatif dans p_payload : "payment_plan"
--      - absent        → comportement actuel inchangé
--      - "on_delivery" → paiement à la livraison (payment_method = cash_on_delivery)
--      - "full"        → tout payer maintenant (orange_money ou mtn_momo)
--      - "deposit"     → payer l'acompte maintenant, le reste à la livraison
--    Pour "full" et "deposit", la commande part en awaiting_payment, le stock
--    est réservé, et elle est annulée si le paiement n'arrive pas à temps.
-- ---------------------------------------------------------------------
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

  if v_preorder and v_store.preorder_requires_payment and not v_online then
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


-- ---------------------------------------------------------------------
-- 8. Démarrer un paiement Mobile Money (appelé par l'Edge Function, service_role)
--    Crée une transaction "pending" avec TA référence, à transmettre à l'agrégateur.
-- ---------------------------------------------------------------------
create or replace function public.create_online_payment(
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
  v_order public.orders%rowtype;
  v_paid numeric;
  v_remaining numeric;
  v_amount numeric;
  v_kind text;
  v_ref text;
  v_tx uuid;
  v_phone text := public.normalize_phone(p_payer_phone);
begin
  if p_method not in ('orange_money', 'mtn_momo') then raise exception 'invalid_method'; end if;
  if coalesce(btrim(p_provider), '') = '' or p_provider = 'manual' then raise exception 'invalid_provider'; end if;
  if v_phone is not null and not public.is_valid_phone(v_phone) then raise exception 'invalid_phone'; end if;

  select * into v_order from public.orders where tracking_token = p_tracking_token for update;
  if not found then raise exception 'not_found'; end if;
  if v_order.status in ('cancelled', 'delivered') then raise exception 'order_closed'; end if;
  if v_order.status = 'awaiting_payment' and v_order.payment_due_at < now() then
    raise exception 'payment_window_expired';
  end if;

  select coalesce(sum(amount) filter (where status = 'confirmed'), 0) into v_paid
  from public.transactions where order_id = v_order.id;
  v_remaining := greatest(v_order.total - v_paid, 0);
  if v_remaining <= 0 then raise exception 'nothing_to_pay'; end if;

  if v_order.payment_plan = 'deposit' and v_paid = 0 then
    v_amount := least(v_order.deposit_amount, v_remaining);
    v_kind := 'deposit';
  elsif v_paid = 0 then
    v_amount := v_remaining;
    v_kind := 'full';
  else
    v_amount := v_remaining;
    v_kind := 'balance';
  end if;

  -- Une seule tentative en attente à la fois pour cette commande
  update public.transactions
  set status = 'cancelled',
      notes = coalesce(notes || ' · ', '') || 'remplacée par une nouvelle tentative'
  where order_id = v_order.id and status = 'pending' and provider <> 'manual';

  v_ref := 'PAY-' || public.random_code(10);

  insert into public.transactions (store_id, order_id, amount, currency, method, provider, provider_reference,
                                   status, kind, payer_phone)
  values (v_order.store_id, v_order.id, v_amount, v_order.currency, p_method, p_provider, v_ref,
          'pending', v_kind, coalesce(v_phone, v_order.customer_phone))
  returning id into v_tx;

  perform public._refresh_payment_status(v_order.id, null);

  return jsonb_build_object(
    'transaction_id', v_tx,
    'reference', v_ref,
    'amount', v_amount,
    'currency', v_order.currency,
    'kind', v_kind,
    'order_reference', v_order.reference,
    'customer_name', v_order.customer_name,
    'payer_phone', coalesce(v_phone, v_order.customer_phone)
  );
end $$;


-- ---------------------------------------------------------------------
-- 9. Confirmer un paiement (appelé par le webhook de l'agrégateur, service_role)
--    Idempotent : un webhook reçu deux fois ne compte qu'une fois.
-- ---------------------------------------------------------------------
create or replace function public.confirm_online_payment(
  p_reference text,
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
  v_tx_id uuid;
  v_order_id uuid;
  v_tx public.transactions%rowtype;
  v_order public.orders%rowtype;
  v_preorder boolean;
  v_paid numeric;
begin
  select id, order_id into v_tx_id, v_order_id
  from public.transactions
  where provider_reference = p_reference and provider <> 'manual';
  if not found then raise exception 'not_found'; end if;

  -- Toujours verrouiller la commande avant la transaction (évite les interblocages)
  select * into v_order from public.orders where id = v_order_id for update;
  select * into v_tx from public.transactions where id = v_tx_id for update;

  if v_tx.status = 'confirmed' then
    return jsonb_build_object('status', 'already_confirmed', 'order_id', v_order.id);
  end if;

  if not p_succeeded then
    if v_tx.status = 'pending' then
      update public.transactions set status = 'failed' where id = v_tx.id;
      perform public._refresh_payment_status(v_order.id, null);
    end if;
    return jsonb_build_object('status', 'failed', 'order_id', v_order.id);
  end if;

  if p_amount is not null and p_amount < v_tx.amount then raise exception 'amount_mismatch'; end if;

  -- L'argent est arrivé : on l'enregistre même si la tentative avait été remplacée ou expirée
  update public.transactions
  set status = 'confirmed',
      confirmed_at = now(),
      notes = case when p_provider_reference is not null
                   then coalesce(notes || ' · ', '') || 'réf. opérateur : ' || left(p_provider_reference, 80)
                   else notes end
  where id = v_tx.id;

  perform public._refresh_payment_status(v_order.id, null);

  if v_order.status = 'awaiting_payment' then
    select exists (
      select 1 from public.order_items oi
      join public.products p on p.id = oi.product_id
      where oi.order_id = v_order.id and p.sale_mode = 'preorder'
    ) into v_preorder;
    update public.orders
    set status = case when v_preorder then 'awaiting_arrival'::public.order_status
                      else 'confirmed'::public.order_status end,
        payment_due_at = null
    where id = v_order.id;
  elsif v_order.status = 'cancelled' then
    insert into public.order_events (order_id, store_id, type, message)
    values (v_order.id, v_order.store_id, 'note',
            'Paiement de ' || v_tx.amount || ' ' || v_tx.currency
            || ' reçu après l''annulation de la commande : à rembourser au client.');
  end if;

  select coalesce(sum(amount) filter (where status = 'confirmed'), 0) into v_paid
  from public.transactions where order_id = v_order.id;
  if v_paid > v_order.total then
    insert into public.order_events (order_id, store_id, type, message)
    values (v_order.id, v_order.store_id, 'note',
            'Trop-perçu de ' || (v_paid - v_order.total) || ' ' || v_order.currency || ' : à rembourser au client.');
  end if;

  perform public.log_activity('payment.confirmed', v_order.store_id, 'transaction', v_tx.id::text,
    jsonb_build_object('amount', v_tx.amount, 'provider', v_tx.provider, 'reference', p_reference));

  return jsonb_build_object(
    'status', 'confirmed',
    'order_id', v_order.id,
    'order_status', (select status from public.orders where id = v_order.id),
    'payment_status', (select payment_status from public.orders where id = v_order.id)
  );
end $$;


-- ---------------------------------------------------------------------
-- 10. Annuler les commandes non payées à temps et libérer le stock
--     5 minutes de marge après l'heure limite, le temps que l'opérateur réponde.
-- ---------------------------------------------------------------------
create or replace function public.expire_unpaid_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select id, store_id from public.orders
    where status = 'awaiting_payment' and payment_due_at < now() - interval '5 minutes'
    for update skip locked
  loop
    if exists (select 1 from public.transactions where order_id = r.id and status = 'confirmed') then
      continue;
    end if;
    perform public._restock_order_items(r.id);
    update public.transactions
    set status = 'cancelled', notes = coalesce(notes || ' · ', '') || 'délai de paiement dépassé'
    where order_id = r.id and status = 'pending';
    update public.orders set status = 'cancelled', payment_due_at = null where id = r.id;
    insert into public.order_events (order_id, store_id, type, message)
    values (r.id, r.store_id, 'note', 'Annulée automatiquement : paiement non reçu à temps.');
    perform public._refresh_payment_status(r.id, null);
    n := n + 1;
  end loop;
  return n;
end $$;

select cron.schedule('relais-expire-unpaid-orders', '* * * * *', 'select public.expire_unpaid_orders()');


-- ---------------------------------------------------------------------
-- 11. « Le lot est arrivé » : un clic passe toutes les précommandes
--     de cet article en "confirmed" (le client le voit sur son suivi).
--     Les commandes qui attendent aussi un AUTRE article en précommande
--     restent en attente : le vendeur les gère à la main.
-- ---------------------------------------------------------------------
create or replace function public.mark_preorder_arrived(p_product_id uuid, p_note text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_store uuid;
  v_ids uuid[];
begin
  select store_id into v_store from public.products where id = p_product_id;
  if not found then raise exception 'not_found'; end if;
  if not public.has_store_permission(v_store, 'orders.edit') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct o.id), '{}') into v_ids
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.store_id = v_store
    and o.status = 'awaiting_arrival'
    and oi.product_id = p_product_id
    and not exists (
      select 1 from public.order_items oi2
      join public.products p2 on p2.id = oi2.product_id
      where oi2.order_id = o.id and oi2.product_id <> p_product_id and p2.sale_mode = 'preorder'
    );

  update public.orders set status = 'confirmed' where id = any (v_ids);

  if nullif(btrim(coalesce(p_note, '')), '') is not null then
    insert into public.order_events (order_id, store_id, type, message, actor_id)
    select id, v_store, 'note', left(btrim(p_note), 1000), (select auth.uid())
    from unnest(v_ids) as id;
  end if;

  perform public.log_activity('preorder.arrived', v_store, 'product', p_product_id::text,
    jsonb_build_object('orders', cardinality(v_ids)));
  return cardinality(v_ids);
end $$;


-- ---------------------------------------------------------------------
-- 12. Page de suivi client (publique, par jeton)
--     Réutilise get_tracking() pour la partie livraison (livreur, position).
-- ---------------------------------------------------------------------
create or replace function public.get_order_tracking(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  s public.stores%rowtype;
  v_paid numeric;
  v_items jsonb;
  v_events jsonb;
  v_eta date;
  v_job_token text;
  v_delivery jsonb;
begin
  if p_token is null or char_length(p_token) <> 32 then return null; end if;
  select * into o from public.orders where tracking_token = p_token;
  if not found then return null; end if;
  select * into s from public.stores where id = o.store_id;

  select coalesce(sum(amount) filter (where status = 'confirmed'), 0) into v_paid
  from public.transactions where order_id = o.id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', oi.name, 'variant', oi.variant_name, 'quantity', oi.quantity,
           'unit_price', oi.unit_price, 'preorder', coalesce(p.sale_mode = 'preorder', false))
         order by oi.created_at), '[]'::jsonb)
    into v_items
  from public.order_items oi
  left join public.products p on p.id = oi.product_id
  where oi.order_id = o.id;

  select max(p.preorder_eta) into v_eta
  from public.order_items oi
  join public.products p on p.id = oi.product_id
  where oi.order_id = o.id and p.sale_mode = 'preorder';

  select coalesce(jsonb_agg(jsonb_build_object(
           'type', e.type, 'status', e.to_status,
           'payment_status', case when e.type = 'payment_changed' then e.message end,
           'at', e.created_at)
         order by e.created_at), '[]'::jsonb)
    into v_events
  from public.order_events e
  where e.order_id = o.id and e.type in ('created', 'status_changed', 'payment_changed');

  if o.current_job_id is not null then
    select tracking_token into v_job_token from public.delivery_jobs where id = o.current_job_id;
    v_delivery := public.get_tracking(v_job_token);
  end if;

  return jsonb_build_object(
    'reference', o.reference,
    'status', o.status,
    'created_at', o.created_at,
    'customer_first_name', split_part(o.customer_name, ' ', 1),
    'store', jsonb_build_object(
      'name', s.name,
      'slug', case when s.is_published then s.slug end,
      'logo_path', s.logo_path,
      'whatsapp', coalesce(s.whatsapp, s.phone)),
    'items', v_items,
    'preorder_eta', v_eta,
    'delivery_mode', o.delivery_mode,
    'currency', o.currency,
    'payment', jsonb_build_object(
      'plan', o.payment_plan,
      'status', o.payment_status,
      'method', o.payment_method,
      'total', o.total,
      'paid', v_paid,
      'remaining', greatest(o.total - v_paid, 0),
      'deposit_amount', o.deposit_amount,
      'due_at', o.payment_due_at),
    'delivery', v_delivery,
    'delivery_token', v_job_token,
    'events', v_events,
    'server_time', now()
  );
end $$;


-- Signal temps réel « la commande a changé » pour la page de suivi client.
-- Le message ne contient aucune donnée : la page relit get_order_tracking().
create or replace function public.orders_broadcast_tracking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status or new.payment_status is distinct from old.payment_status
     or new.current_job_id is distinct from old.current_job_id then
    begin
      perform realtime.send(jsonb_build_object('at', now()), 'changed', 'order:' || new.tracking_token, false);
    exception when others then
      null;
    end;
  end if;
  return null;
end $$;

drop trigger if exists orders_broadcast_tracking on public.orders;
create trigger orders_broadcast_tracking
  after update on public.orders
  for each row execute function public.orders_broadcast_tracking();


-- ---------------------------------------------------------------------
-- 13. Création de la course : bloque les commandes pas encore prêtes et
--     fait encaisser le SOLDE par le livreur quand un acompte a été payé.
--     (Reprise de la fonction existante : seules les lignes marquées NOUVEAU changent.)
-- ---------------------------------------------------------------------
create or replace function public.create_delivery_job(p_order_id uuid, p_options jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_store public.stores%rowtype;
  v_opts jsonb := coalesce(p_options, '{}'::jsonb);
  v_pickup_address text;
  v_pickup_lat double precision;
  v_pickup_lng double precision;
  v_collect numeric;
  v_summary text;
  v_job uuid;
  v_ref text;
  v_token text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'not_found'; end if;
  if not (public.has_store_permission(v_order.store_id, 'couriers.assign')
          or public.has_store_permission(v_order.store_id, 'orders.edit')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_store from public.stores where id = v_order.store_id;
  if v_store.status <> 'active' then raise exception 'store_suspended'; end if;
  if (public.store_plan(v_store.id)).max_couriers = 0 then raise exception 'plan_no_couriers'; end if;
  if v_order.delivery_mode <> 'delivery' then raise exception 'order_is_pickup'; end if;
  if v_order.status in ('delivered', 'cancelled') then raise exception 'order_closed'; end if;
  -- NOUVEAU : pas de course tant que la commande n'est pas payée ou que le lot n'est pas arrivé
  if v_order.status in ('awaiting_payment', 'awaiting_arrival') then raise exception 'order_not_ready'; end if;
  if v_order.delivery_address is null then raise exception 'address_required'; end if;
  if v_order.current_job_id is not null and exists (
    select 1 from public.delivery_jobs
    where id = v_order.current_job_id and status not in ('delivered', 'failed', 'cancelled')
  ) then
    raise exception 'job_already_exists';
  end if;

  v_pickup_address := coalesce(nullif(trim(v_opts ->> 'pickup_address'), ''), v_store.address);
  if v_pickup_address is null then raise exception 'pickup_address_required'; end if;
  v_pickup_lat := coalesce(nullif(v_opts ->> 'pickup_lat', '')::double precision, v_store.lat);
  v_pickup_lng := coalesce(nullif(v_opts ->> 'pickup_lng', '')::double precision, v_store.lng);

  v_collect := case
    when nullif(v_opts ->> 'collect_amount', '') is not null then greatest((v_opts ->> 'collect_amount')::numeric, 0)
    when v_order.payment_status = 'unpaid' and v_order.payment_method = 'cash_on_delivery' then v_order.total
    -- NOUVEAU : acompte payé → le livreur encaisse le reste
    when v_order.payment_status = 'partial' then greatest(v_order.total - coalesce((
      select sum(amount) from public.transactions where order_id = v_order.id and status = 'confirmed'), 0), 0)
    else 0
  end;

  select left(string_agg(quantity::text || ' × ' || name || coalesce(' (' || variant_name || ')', ''), ', ' order by created_at), 500)
    into v_summary
  from public.order_items where order_id = p_order_id;

  insert into public.delivery_jobs (
    source, store_id, order_id, pickup_name, pickup_phone, pickup_address, pickup_lat, pickup_lng,
    dropoff_name, dropoff_phone, dropoff_address, dropoff_lat, dropoff_lng,
    package_description, instructions, distance_km, price, collect_amount, currency,
    payment_method, payment_status, payer, share_courier_phone, created_by
  ) values (
    'store_order', v_store.id, v_order.id, v_store.name, coalesce(v_store.phone, v_store.whatsapp),
    v_pickup_address, v_pickup_lat, v_pickup_lng,
    v_order.customer_name, v_order.customer_phone, v_order.delivery_address, v_order.delivery_lat, v_order.delivery_lng,
    coalesce(nullif(trim(v_opts ->> 'package_description'), ''), v_summary),
    coalesce(nullif(trim(v_opts ->> 'instructions'), ''), v_order.instructions),
    round(public.haversine_km(v_pickup_lat, v_pickup_lng, v_order.delivery_lat, v_order.delivery_lng)::numeric, 2),
    v_order.delivery_fee, v_collect, v_order.currency,
    v_order.payment_method, v_order.payment_status, 'recipient', v_store.share_courier_phone, (select auth.uid())
  )
  returning id, reference, tracking_token into v_job, v_ref, v_token;

  update public.orders set current_job_id = v_job where id = v_order.id;
  perform public.log_activity('delivery.created', v_store.id, 'delivery_job', v_job::text,
    jsonb_build_object('reference', v_ref, 'order', v_order.reference));

  if public.try_uuid(v_opts ->> 'courier_id') is not null then
    perform public.assign_courier(v_job, (v_opts ->> 'courier_id')::uuid);
  end if;

  return jsonb_build_object('id', v_job, 'reference', v_ref, 'tracking_token', v_token);
end $function$;


-- ---------------------------------------------------------------------
-- 14. Droits d'exécution
--     (Les fonctions remplacées par CREATE OR REPLACE gardent leurs droits actuels.)
-- ---------------------------------------------------------------------
-- Fonctions internes / triggers : personne en dehors du serveur
revoke all on function public.products_set_share_code() from public, anon, authenticated;
revoke all on function public.orders_set_tracking_token() from public, anon, authenticated;
revoke all on function public.orders_broadcast_tracking() from public, anon, authenticated;

-- Paiement et expiration : uniquement les Edge Functions (clé service_role)
revoke all on function public.create_online_payment(text, text, public.payment_method, text) from public, anon, authenticated;
revoke all on function public.confirm_online_payment(text, boolean, numeric, text) from public, anon, authenticated;
revoke all on function public.expire_unpaid_orders() from public, anon, authenticated;
grant execute on function public.create_online_payment(text, text, public.payment_method, text) to service_role;
grant execute on function public.confirm_online_payment(text, boolean, numeric, text) to service_role;
grant execute on function public.expire_unpaid_orders() to service_role;

-- Vendeur connecté
revoke all on function public.mark_preorder_arrived(uuid, text) from public, anon;
grant execute on function public.mark_preorder_arrived(uuid, text) to authenticated, service_role;

-- Client sans compte (page de suivi)
revoke all on function public.get_order_tracking(text) from public;
grant execute on function public.get_order_tracking(text) to anon, authenticated, service_role;
