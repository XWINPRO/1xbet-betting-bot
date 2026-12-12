-- =====================================================================
-- Remboursement : possible aussi avant la livraison
-- ---------------------------------------------------------------------
-- Le client qui a payé en ligne peut signaler un problème tant que son argent
-- est bloqué : avant la livraison (commande qui n'arrive pas, plus voulue) ou
-- dans le délai après la livraison. La boutique accepte (remboursement) ou
-- refuse (l'administrateur tranche). Un remboursement accordé avant la
-- livraison annule la commande et sa course.
-- =====================================================================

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
  if e.status <> 'held' or o.status = 'cancelled' then raise exception 'refund_not_possible'; end if;
  -- Avant la livraison (commande qui tarde, plus voulue…) ou dans le délai après la livraison
  if o.status = 'delivered' and e.release_after is not null and e.release_after < now() then
    raise exception 'refund_window_closed';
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
                            and o.status <> 'cancelled'
                            and (o.status <> 'delivered' or e.release_after is null or e.release_after > now()));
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

-- Annule une commande pas encore livrée dont le paiement en ligne est remboursé
create or replace function public._cancel_order_after_refund(p_order_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.status in ('delivered', 'cancelled') then return; end if;
  if o.current_job_id is not null then
    update public.delivery_assignments set status = 'revoked', responded_at = now()
    where job_id = o.current_job_id and status in ('offered', 'accepted');
    update public.delivery_jobs
    set status = 'cancelled', cancel_reason = left(p_note, 500)
    where id = o.current_job_id and status in ('pending', 'offered', 'accepted', 'picked_up', 'in_transit');
  end if;
  perform public._restock_order_items(p_order_id);
  update public.orders set status = 'cancelled' where id = p_order_id;
  insert into public.order_events (order_id, store_id, type, message)
  values (o.id, o.store_id, 'note', left(p_note, 1000));
end $$;

create or replace function public.vendor_respond_refund(p_order_id uuid, p_accept boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  e public.order_escrows%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into o from public.orders where id = p_order_id;
  if not found then raise exception 'not_found'; end if;
  if not public.has_store_permission(o.store_id, 'orders.edit') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into e from public.order_escrows where order_id = o.id for update;
  if not found or e.status <> 'refund_requested' then raise exception 'invalid_transition'; end if;

  if p_accept then
    update public.order_escrows
    set vendor_response = 'accepted', vendor_note = left(v_note, 1000), vendor_responded_at = now(), updated_at = now()
    where id = e.id;
    perform public._escrow_start_refund(e.id, 'accepté par la boutique');
    perform public._cancel_order_after_refund(o.id, 'Commande annulée : remboursement accepté par la boutique.');
  else
    if char_length(coalesce(v_note, '')) < 3 then raise exception 'reason_required'; end if;
    update public.order_escrows
    set status = 'disputed', vendor_response = 'refused', vendor_note = left(v_note, 1000),
        vendor_responded_at = now(), updated_at = now()
    where id = e.id;
    insert into public.order_events (order_id, store_id, type, message)
    values (o.id, o.store_id, 'note',
            'La boutique refuse le remboursement : ' || left(v_note, 1000) || '. L''administrateur va trancher.');
  end if;
  perform public.log_activity(case when p_accept then 'escrow.refund_accepted' else 'escrow.refund_refused' end,
    o.store_id, 'order', o.id::text, jsonb_build_object('note', left(coalesce(v_note, ''), 300)));
end $$;

create or replace function public.admin_resolve_escrow(p_escrow_id uuid, p_decision text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.order_escrows%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_decision not in ('refund', 'release') then raise exception 'invalid_input'; end if;
  if char_length(v_note) < 3 then raise exception 'reason_required'; end if;
  select * into e from public.order_escrows where id = p_escrow_id for update;
  if not found then raise exception 'not_found'; end if;
  if e.status not in ('held', 'refund_requested', 'disputed') then raise exception 'invalid_transition'; end if;

  update public.order_escrows
  set admin_decision = p_decision, admin_note = left(v_note, 1000),
      decided_by = (select auth.uid()), decided_at = now(), updated_at = now()
  where id = e.id;
  insert into public.order_events (order_id, store_id, type, message)
  values (e.order_id, e.store_id, 'note',
          'Décision de l''administrateur : '
          || case when p_decision = 'refund' then 'rembourser le client' else 'payer le vendeur' end
          || ' (' || left(v_note, 500) || ').');

  if p_decision = 'refund' then
    perform public._escrow_start_refund(e.id, 'décision de l''administrateur');
    perform public._cancel_order_after_refund(e.order_id, 'Commande annulée : remboursement décidé par l''administrateur.');
  else
    perform public._escrow_start_release(e.id);
  end if;
  perform public.log_activity('admin.escrow_' || p_decision, e.store_id, 'order', e.order_id::text,
    jsonb_build_object('note', left(v_note, 300)));
end $$;

revoke all on function public._cancel_order_after_refund(uuid, text) from public, anon, authenticated;
