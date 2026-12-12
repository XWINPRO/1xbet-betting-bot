-- =====================================================================
-- Solde du vendeur et confirmation de réception réservée au client
-- ---------------------------------------------------------------------
-- 1. L'argent libéré d'une vente n'est plus envoyé tout seul : il s'ajoute
--    au solde du vendeur, qui le retire quand il veut (bouton « Retirer »)
--    vers son numéro Orange Money ou MTN. Les frais du retrait sont à sa
--    charge.
-- 2. Seul le client confirme la réception d'une commande payée en ligne :
--    - le vendeur ne peut plus la marquer « livrée » (c'est le livreur, ou
--      le client avec « J'ai bien reçu ») ;
--    - « J'ai bien reçu » et « Signaler un problème » exigent la clé remise
--      au navigateur qui a payé, et sont refusés aux comptes de la boutique.
-- =====================================================================

insert into public.platform_settings (key, value, description) values
  ('payments.min_withdrawal', to_jsonb(500), 'Montant minimum d''un retrait vendeur (FCFA)')
on conflict (key) do nothing;

alter table public.payouts drop constraint if exists payouts_kind_check;
alter table public.payouts add constraint payouts_kind_check
  check (kind in ('vendor_release', 'customer_refund', 'vendor_withdrawal'));

-- ---------------------------------------------------------------------
-- Clés du client (navigateur qui a payé)
-- ---------------------------------------------------------------------
create table if not exists public.order_buyer_keys (
  order_id uuid not null references public.orders(id) on delete cascade,
  key_hash text not null,
  created_at timestamptz not null default now(),
  primary key (order_id, key_hash)
);
alter table public.order_buyer_keys enable row level security;
revoke all on table public.order_buyer_keys from public, anon, authenticated;

create or replace function public.server_add_buyer_key(p_secret text, p_tracking_token text, p_key_hash text)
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
  select id into v_order from public.orders where tracking_token = p_tracking_token;
  if v_order is null then raise exception 'not_found'; end if;
  if (select count(*) from public.order_buyer_keys where order_id = v_order) >= 10 then return; end if;
  insert into public.order_buyer_keys (order_id, key_hash) values (v_order, p_key_hash)
  on conflict do nothing;
end $$;

-- Le client de cette commande ? (clé du navigateur qui a payé, et pas un compte de la boutique)
create or replace function public._is_order_buyer(p_order_id uuid, p_store_id uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select char_length(coalesce(p_key, '')) >= 32
     and exists (select 1 from public.order_buyer_keys
                 where order_id = p_order_id and key_hash = public._hash_token(p_key))
     and not public.is_store_member(p_store_id)
     and not public.is_store_courier(p_store_id)
$$;

-- ---------------------------------------------------------------------
-- Libération : l'argent s'ajoute au solde du vendeur
-- ---------------------------------------------------------------------
create or replace function public._escrow_start_release(p_escrow_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.order_escrows%rowtype;
  v_comm numeric;
  v_due numeric;
  v_added numeric;
begin
  select * into e from public.order_escrows where id = p_escrow_id for update;
  if not found then raise exception 'not_found'; end if;
  if e.status in ('refunding', 'refunded') then raise exception 'invalid_transition'; end if;

  v_comm := round(e.held_amount * e.commission_percent / 100.0);
  v_due := greatest(floor(e.held_amount - e.provider_fees - v_comm), 0);
  v_added := v_due - case when e.status in ('releasing', 'released') then e.payout_amount else 0 end;

  update public.order_escrows
  set status = 'released', commission_amount = v_comm, payout_amount = v_due,
      released_at = coalesce(released_at, now()), updated_at = now()
  where id = e.id;

  if v_added > 0 then
    insert into public.order_events (order_id, store_id, type, message)
    values (e.order_id, e.store_id, 'note',
            'Paiement en ligne libéré : ' || public._money(v_added, e.currency) || ' ajoutés au solde du vendeur'
            || case when e.provider_fees > 0 then ', après ' || public._money(e.provider_fees, e.currency) || ' de frais de paiement' else '' end
            || case when v_comm > 0 then ' et ' || public._money(v_comm, e.currency) || ' de commission' else '' end || '.');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Solde et retraits du vendeur
-- ---------------------------------------------------------------------
create or replace function public._store_balance(p_store_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sum(payout_amount) from public.order_escrows
                   where store_id = p_store_id and status in ('releasing', 'released')), 0)
       - coalesce((select sum(amount) from public.payouts
                   where store_id = p_store_id and kind in ('vendor_withdrawal', 'vendor_release')
                     and status <> 'cancelled'), 0)
       - coalesce((select sum(provider_fee) from public.payouts
                   where store_id = p_store_id and kind = 'vendor_withdrawal' and status = 'succeeded'), 0)
$$;

create or replace function public.get_store_balance(p_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.has_store_permission(p_store_id, 'orders.edit')
          or public.has_store_permission(p_store_id, 'stats.view')
          or public.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'available', public._store_balance(p_store_id),
    'held', coalesce((select sum(held_amount) from public.order_escrows
                      where store_id = p_store_id and status in ('held', 'refund_requested', 'disputed')), 0),
    'withdrawing', coalesce((select sum(amount) from public.payouts
                             where store_id = p_store_id and kind = 'vendor_withdrawal'
                               and status not in ('succeeded', 'cancelled')), 0),
    'withdrawn', coalesce((select sum(amount) from public.payouts
                           where store_id = p_store_id and kind in ('vendor_withdrawal', 'vendor_release')
                             and status = 'succeeded'), 0),
    'min_withdrawal', public._setting_numeric('payments.min_withdrawal', 500)
  );
end $$;

create or replace function public.request_vendor_withdrawal(p_store_id uuid, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.store_payout_accounts%rowtype;
  v_amount numeric := floor(coalesce(p_amount, 0));
  v_min numeric := public._setting_numeric('payments.min_withdrawal', 500);
  v_currency text;
  v_ref text;
begin
  if not public.is_store_owner(p_store_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  -- Un retrait à la fois par boutique : on verrouille la boutique le temps du calcul
  select currency into v_currency from public.stores where id = p_store_id for update;
  select * into a from public.store_payout_accounts where store_id = p_store_id;
  if not found then raise exception 'payout_account_missing'; end if;
  if v_amount < v_min then raise exception 'withdrawal_too_small'; end if;
  if v_amount > public._store_balance(p_store_id) then raise exception 'insufficient_balance'; end if;
  if (select count(*) from public.payouts where store_id = p_store_id and kind = 'vendor_withdrawal'
        and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many_requests';
  end if;

  v_ref := 'RET-' || public.random_code(10);
  insert into public.payouts (reference, kind, store_id, amount, currency, service, receiver, receiver_name, status)
  values (v_ref, 'vendor_withdrawal', p_store_id, v_amount, coalesce(v_currency, 'XAF'),
          a.service, a.phone, a.holder_name, 'queued');
  perform public.log_activity('store.withdrawal_requested', p_store_id, 'payout', v_ref,
    jsonb_build_object('amount', v_amount, 'service', a.service, 'phone_end', right(a.phone, 3)));
  return jsonb_build_object('reference', v_ref, 'amount', v_amount);
end $$;

-- L'administrateur annule un retrait bloqué : l'argent revient sur le solde du vendeur
create or replace function public.admin_cancel_withdrawal(p_payout_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payouts%rowtype;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into p from public.payouts where id = p_payout_id for update;
  if not found or p.kind <> 'vendor_withdrawal' then raise exception 'not_found'; end if;
  if p.status not in ('queued', 'failed', 'needs_attention') then raise exception 'invalid_transition'; end if;
  update public.payouts
  set status = 'cancelled', last_error = left(coalesce(nullif(btrim(p_note), ''), 'Annulé par l''administration'), 500),
      updated_at = now()
  where id = p.id;
  perform public.log_activity('admin.withdrawal_cancelled', p.store_id, 'payout', p.reference,
    jsonb_build_object('note', left(coalesce(p_note, ''), 300)));
end $$;

create or replace function public.admin_retry_payout(p_payout_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payouts%rowtype;
  a public.store_payout_accounts%rowtype;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into p from public.payouts where id = p_payout_id for update;
  if not found then raise exception 'not_found'; end if;
  if p.status not in ('failed', 'needs_attention', 'waiting_account') then raise exception 'invalid_transition'; end if;
  if p.kind in ('vendor_release', 'vendor_withdrawal') then
    select * into a from public.store_payout_accounts where store_id = p.store_id;
    if not found then raise exception 'payout_account_missing'; end if;
    update public.payouts set service = a.service, receiver = a.phone, receiver_name = a.holder_name where id = p.id;
  elsif p.receiver is null or p.service is null then
    raise exception 'payout_account_missing';
  end if;
  update public.payouts
  set status = 'queued', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
  where id = p.id;
  perform public.log_activity('admin.payout_retried', p.store_id, 'payout', p.reference, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Le vendeur ne peut plus marquer « livrée » une commande payée en ligne
-- ---------------------------------------------------------------------
create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_job public.delivery_jobs%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'not_found'; end if;
  if not public.has_store_permission(v_order.store_id, 'orders.edit') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_order.status = p_status then return; end if;
  if not public.order_transition_allowed(v_order.status, p_status) then
    raise exception 'invalid_transition';
  end if;
  -- Paiement en ligne bloqué : la livraison est confirmée par le livreur ou par le client, pas par la boutique
  if p_status = 'delivered' and exists (
       select 1 from public.order_escrows
       where order_id = p_order_id and status in ('held', 'refund_requested', 'disputed')) then
    raise exception 'buyer_confirmation_required';
  end if;

  if v_order.current_job_id is not null then
    select * into v_job from public.delivery_jobs where id = v_order.current_job_id for update;
    if found and v_job.status in ('pending', 'offered', 'accepted', 'picked_up', 'in_transit') then
      if p_status in ('handed_to_courier', 'in_transit', 'delivered', 'delivery_failed') then
        raise exception 'job_in_progress';
      end if;
      if p_status = 'cancelled' then
        update public.delivery_assignments set status = 'revoked', responded_at = now()
        where job_id = v_job.id and status in ('offered', 'accepted');
        update public.delivery_jobs
        set status = 'cancelled', cancel_reason = coalesce(nullif(trim(p_note), ''), 'Commande annulée')
        where id = v_job.id;
      end if;
    end if;
  end if;

  if p_status = 'cancelled' then
    perform public._restock_order_items(p_order_id);
  end if;

  update public.orders set status = p_status where id = p_order_id;

  if nullif(trim(coalesce(p_note, '')), '') is not null then
    insert into public.order_events (order_id, store_id, type, message, actor_id)
    values (p_order_id, v_order.store_id, 'note', left(trim(p_note), 1000), (select auth.uid()));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Actions du client, réservées au navigateur qui a payé
-- ---------------------------------------------------------------------
drop function if exists public.confirm_order_received(text);
drop function if exists public.request_order_refund(text, text);

create or replace function public.confirm_order_received(p_token text, p_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  e public.order_escrows%rowtype;
  v_job_token text;
begin
  if p_token is null or char_length(p_token) <> 32 then raise exception 'not_found'; end if;
  select * into o from public.orders where tracking_token = p_token for update;
  if not found then raise exception 'not_found'; end if;
  select * into e from public.order_escrows where order_id = o.id for update;

  if not found then
    -- Commande sans paiement en ligne : simple accusé de réception de la livraison
    if o.status <> 'delivered' then raise exception 'order_not_delivered'; end if;
  else
    if not public._is_order_buyer(o.id, o.store_id, p_key) then raise exception 'buyer_only'; end if;
    if e.status not in ('held', 'refund_requested', 'disputed') then
      return jsonb_build_object('status', e.status);
    end if;
    if o.status not in ('ready_for_pickup', 'handed_to_courier', 'in_transit', 'delivered', 'delivery_failed') then
      raise exception 'order_not_shipped';
    end if;
    if o.status <> 'delivered' then
      update public.orders set status = 'delivered' where id = o.id;
    end if;
  end if;

  if o.current_job_id is not null then
    select tracking_token into v_job_token from public.delivery_jobs where id = o.current_job_id;
    if v_job_token is not null then perform public.confirm_delivery_receipt(v_job_token); end if;
  end if;

  if e.id is not null then
    update public.order_escrows set buyer_confirmed_at = now(), updated_at = now() where id = e.id;
    insert into public.order_events (order_id, store_id, type, message)
    values (o.id, o.store_id, 'note', 'Le client a confirmé avoir bien reçu sa commande.');
    perform public._escrow_start_release(e.id);
    perform public.log_activity('escrow.buyer_confirmed', o.store_id, 'order', o.id::text, '{}'::jsonb);
  end if;

  return jsonb_build_object('status', coalesce((select status from public.order_escrows where order_id = o.id), 'none'));
end $$;

create or replace function public.request_order_refund(p_token text, p_reason text, p_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  e public.order_escrows%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if p_token is null or char_length(p_token) <> 32 then raise exception 'not_found'; end if;
  select * into o from public.orders where tracking_token = p_token for update;
  if not found then raise exception 'not_found'; end if;
  select * into e from public.order_escrows where order_id = o.id for update;
  if not found then raise exception 'no_online_payment'; end if;
  if not public._is_order_buyer(o.id, o.store_id, p_key) then raise exception 'buyer_only'; end if;
  if e.status <> 'held' then raise exception 'refund_not_possible'; end if;
  if o.status = 'delivered' then
    if e.release_after is not null and e.release_after < now() then raise exception 'refund_window_closed'; end if;
  elsif o.status <> 'delivery_failed' then
    raise exception 'order_not_delivered';
  end if;
  if char_length(v_reason) < 5 then raise exception 'reason_required'; end if;

  update public.order_escrows
  set status = 'refund_requested', refund_reason = left(v_reason, 1000), refund_requested_at = now(), updated_at = now()
  where id = e.id;
  insert into public.order_events (order_id, store_id, type, message)
  values (o.id, o.store_id, 'note', 'Le client demande un remboursement : ' || left(v_reason, 1000));
  perform public.log_activity('escrow.refund_requested', o.store_id, 'order', o.id::text,
    jsonb_build_object('reason', left(v_reason, 300)));
  return jsonb_build_object('status', 'refund_requested');
end $$;

-- Ce que la page de suivi propose au client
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
  e public.order_escrows%rowtype;
  v_paid numeric;
  v_items jsonb;
  v_events jsonb;
  v_eta date;
  v_job_token text;
  v_delivery jsonb;
  v_escrow jsonb;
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
           'type', e2.type, 'status', e2.to_status,
           'payment_status', case when e2.type = 'payment_changed' then e2.message end,
           'at', e2.created_at)
         order by e2.created_at), '[]'::jsonb)
    into v_events
  from public.order_events e2
  where e2.order_id = o.id and e2.type in ('created', 'status_changed', 'payment_changed');

  if o.current_job_id is not null then
    select tracking_token into v_job_token from public.delivery_jobs where id = o.current_job_id;
    v_delivery := public.get_tracking(v_job_token);
  end if;

  select * into e from public.order_escrows where order_id = o.id;
  if found then
    v_escrow := jsonb_build_object(
      'status', e.status,
      'amount', e.held_amount,
      'delivered_at', e.delivered_at,
      'release_after', e.release_after,
      'buyer_confirmed_at', e.buyer_confirmed_at,
      'refund_requested_at', e.refund_requested_at,
      'vendor_response', e.vendor_response,
      'can_confirm', e.status in ('held', 'refund_requested', 'disputed')
                     and o.status in ('ready_for_pickup', 'handed_to_courier', 'in_transit', 'delivered', 'delivery_failed'),
      'can_request_refund', e.status = 'held'
                            and ((o.status = 'delivered' and (e.release_after is null or e.release_after > now()))
                                 or o.status = 'delivery_failed'));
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
    'escrow', v_escrow,
    'delivery', v_delivery,
    'delivery_token', v_job_token,
    'events', v_events,
    'server_time', now()
  );
end $$;

-- ---------------------------------------------------------------------
-- Vue d'ensemble : les soldes des vendeurs font partie de l'argent à garder
-- ---------------------------------------------------------------------
create or replace function public.admin_payments_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_orders numeric; v_orders_fees numeric;
  v_subs numeric; v_subs_fees numeric;
  v_vendors numeric; v_refunds numeric; v_payout_fees numeric;
  v_held numeric; v_to_send numeric; v_comm numeric; v_balances numeric;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;

  select coalesce(sum(amount), 0), coalesce(sum(provider_fee), 0) into v_orders, v_orders_fees
  from public.transactions where provider = 'mesomb' and status in ('confirmed', 'refunded');

  select coalesce(sum(amount), 0), coalesce(sum(provider_fee), 0) into v_subs, v_subs_fees
  from public.store_subscriptions where provider = 'mesomb' and paid_at is not null;

  select coalesce(sum(amount) filter (where kind in ('vendor_release', 'vendor_withdrawal')), 0),
         coalesce(sum(amount) filter (where kind = 'customer_refund'), 0),
         coalesce(sum(provider_fee), 0)
    into v_vendors, v_refunds, v_payout_fees
  from public.payouts where status = 'succeeded';

  select coalesce(sum(held_amount), 0) into v_held
  from public.order_escrows where status in ('held', 'refund_requested', 'disputed');

  select coalesce(sum(amount), 0) into v_to_send
  from public.payouts where status not in ('succeeded', 'cancelled');

  select coalesce(sum(commission_amount), 0) into v_comm
  from public.order_escrows where status in ('releasing', 'released');

  -- Soldes des vendeurs pas encore demandés en retrait
  select coalesce(sum(public._store_balance(s.id)), 0) into v_balances
  from public.stores s
  where exists (select 1 from public.order_escrows e where e.store_id = s.id);

  return jsonb_build_object(
    'orders_collected', v_orders,
    'orders_fees', v_orders_fees,
    'subscriptions_collected', v_subs,
    'subscriptions_fees', v_subs_fees,
    'paid_to_vendors', v_vendors,
    'refunded_to_customers', v_refunds,
    'payout_fees', v_payout_fees,
    'commissions', v_comm,
    'vendor_balances', v_balances,
    'expected_balance', v_orders - v_orders_fees + v_subs - v_subs_fees - v_vendors - v_refunds - v_payout_fees,
    'reserved', v_held + v_to_send + v_balances,
    'held', v_held,
    'to_send', v_to_send,
    'platform_share', v_orders - v_orders_fees + v_subs - v_subs_fees - v_vendors - v_refunds - v_payout_fees
                      - v_held - v_to_send - v_balances,
    'disputes', (select count(*) from public.order_escrows where status in ('refund_requested', 'disputed')),
    'payouts_attention', (select count(*) from public.payouts where status in ('needs_attention', 'waiting_account'))
  );
end $$;

-- ---------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------
revoke all on function public._is_order_buyer(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public._store_balance(uuid) from public, anon, authenticated;

revoke all on function public.server_add_buyer_key(text, text, text) from public;
grant execute on function public.server_add_buyer_key(text, text, text) to anon, authenticated, service_role;

revoke all on function public.confirm_order_received(text, text) from public;
revoke all on function public.request_order_refund(text, text, text) from public;
grant execute on function public.confirm_order_received(text, text) to anon, authenticated;
grant execute on function public.request_order_refund(text, text, text) to anon, authenticated;

revoke all on function public.get_store_balance(uuid) from public, anon;
revoke all on function public.request_vendor_withdrawal(uuid, numeric) from public, anon;
revoke all on function public.admin_cancel_withdrawal(uuid, text) from public, anon;
grant execute on function public.get_store_balance(uuid) to authenticated;
grant execute on function public.request_vendor_withdrawal(uuid, numeric) to authenticated;
grant execute on function public.admin_cancel_withdrawal(uuid, text) to authenticated;
