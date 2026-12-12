-- =====================================================================
-- Paiement en ligne (MeSomb) : l'argent est bloqué jusqu'à la réception
-- ---------------------------------------------------------------------
-- 1. Le client paie en ligne. L'argent arrive sur le compte marchand de
--    la plateforme chez l'agrégateur ; la commande reçoit un séquestre
--    (order_escrows) qui le met de côté pour le vendeur.
-- 2. À la livraison, le client dispose de payments.escrow_hours heures
--    (48 par défaut) pour confirmer la réception ou demander un
--    remboursement. Sans réponse, l'argent est versé au vendeur.
-- 3. Demande de remboursement : le vendeur accepte ou refuse. S'il refuse,
--    ou ne répond pas dans le même délai, l'administrateur tranche.
-- 4. Les versements (payouts) sont envoyés par le serveur du site sur le
--    numéro Mobile Money du vendeur (ou du client pour un remboursement).
--    Les frais de l'agrégateur sont à la charge du vendeur ; la plateforme
--    prélève payments.free_commission_percent % sur les ventes des
--    boutiques au plan gratuit.
-- 5. Les abonnements peuvent être payés en ligne : ils sont activés dès
--    que le paiement est vérifié auprès de l'agrégateur.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Réglages
-- ---------------------------------------------------------------------
insert into public.platform_settings (key, value, description) values
  ('payments.free_commission_percent', to_jsonb(5),
   'Commission (%) prélevée sur les ventes payées en ligne des boutiques au plan gratuit'),
  ('payments.escrow_hours', to_jsonb(48),
   'Délai (heures) après la livraison pendant lequel le client peut demander un remboursement'),
  ('payments.tick_url', to_jsonb('https://relais-livraison.vercel.app/api/payments/tick'::text),
   'Adresse appelée par la base pour lancer les versements et vérifier les paiements')
on conflict (key) do nothing;

create or replace function public._setting_numeric(p_key text, p_default numeric)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric end
     from public.platform_settings where key = p_key),
    p_default)
$$;

create or replace function public._setting_text(p_key text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select value #>> '{}' from public.platform_settings where key = p_key
$$;

-- Contrôles propres aux nouveaux réglages
create or replace function public.admin_update_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select value into v_old from public.platform_settings where key = p_key;
  if not found then raise exception 'not_found'; end if;
  if jsonb_typeof(v_old) <> jsonb_typeof(p_value) then raise exception 'invalid_setting_value'; end if;
  if jsonb_typeof(p_value) = 'number' and ((p_value #>> '{}')::numeric < 0 or (p_value #>> '{}')::numeric > 1000000) then
    raise exception 'invalid_setting_value';
  end if;
  if jsonb_typeof(p_value) = 'string' and char_length(p_value #>> '{}') > 200 then
    raise exception 'invalid_setting_value';
  end if;
  if p_key like 'location.%' and (p_value #>> '{}')::numeric < 3 then raise exception 'invalid_setting_value'; end if;
  if p_key = 'payments.free_commission_percent' and (p_value #>> '{}')::numeric > 50 then
    raise exception 'invalid_setting_value';
  end if;
  if p_key = 'payments.escrow_hours' and ((p_value #>> '{}')::numeric < 1 or (p_value #>> '{}')::numeric > 720) then
    raise exception 'invalid_setting_value';
  end if;
  if p_key = 'payments.tick_url' and (p_value #>> '{}') !~ '^https://[A-Za-z0-9.-]+(/[A-Za-z0-9._~/-]*)?$' then
    raise exception 'invalid_setting_value';
  end if;
  update public.platform_settings set value = p_value, updated_by = (select auth.uid()) where key = p_key;
  perform public.log_activity('admin.setting_updated', null, 'setting', p_key,
    jsonb_build_object('from', v_old, 'to', p_value));
end $$;

-- ---------------------------------------------------------------------
-- Frais réels de l'agrégateur, par paiement et par abonnement
-- ---------------------------------------------------------------------
alter table public.transactions
  add column if not exists provider_fee numeric(12,2) not null default 0;

alter table public.store_subscriptions
  add column if not exists provider text not null default 'manual',
  add column if not exists provider_fee numeric(12,2) not null default 0,
  add column if not exists external_reference text,
  add column if not exists paid_at timestamptz;

-- ---------------------------------------------------------------------
-- Numéro de versement des boutiques (jamais lisible directement)
-- ---------------------------------------------------------------------
create table if not exists public.store_payout_accounts (
  store_id uuid primary key references public.stores(id) on delete cascade,
  service text not null check (service in ('MTN', 'ORANGE')),
  phone text not null,
  holder_name text not null,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.store_payout_accounts enable row level security;
revoke all on table public.store_payout_accounts from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Séquestres et versements
-- ---------------------------------------------------------------------
create table if not exists public.order_escrows (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  store_id uuid not null references public.stores(id) on delete restrict,
  currency text not null,
  status text not null default 'held'
    check (status in ('held', 'refund_requested', 'disputed', 'releasing', 'released', 'refunding', 'refunded')),
  held_amount numeric(12,2) not null default 0,
  provider_fees numeric(12,2) not null default 0,
  commission_percent numeric(5,2) not null default 0,
  commission_amount numeric(12,2) not null default 0,
  payout_amount numeric(12,2) not null default 0,
  delivered_at timestamptz,
  release_after timestamptz,
  buyer_confirmed_at timestamptz,
  refund_reason text,
  refund_requested_at timestamptz,
  vendor_response text check (vendor_response in ('accepted', 'refused')),
  vendor_note text,
  vendor_responded_at timestamptz,
  admin_decision text check (admin_decision in ('refund', 'release')),
  admin_note text,
  decided_by uuid,
  decided_at timestamptz,
  released_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists order_escrows_store_idx on public.order_escrows (store_id, created_at desc);
create index if not exists order_escrows_due_idx on public.order_escrows (release_after) where status = 'held';
create index if not exists order_escrows_status_idx on public.order_escrows (status);

create table if not exists public.payouts (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  kind text not null check (kind in ('vendor_release', 'customer_refund')),
  escrow_id uuid references public.order_escrows(id) on delete restrict,
  store_id uuid references public.stores(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  transaction_id uuid references public.transactions(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null,
  service text check (service in ('MTN', 'ORANGE')),
  receiver text,
  receiver_name text,
  status text not null default 'queued'
    check (status in ('waiting_account', 'queued', 'processing', 'pending', 'succeeded', 'failed', 'needs_attention', 'cancelled')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  provider_trx_id text,
  provider_reference text,
  provider_fee numeric(12,2) not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists payouts_todo_idx on public.payouts (next_attempt_at) where status in ('queued', 'failed');
create index if not exists payouts_escrow_idx on public.payouts (escrow_id);
create index if not exists payouts_store_idx on public.payouts (store_id, created_at desc);
create index if not exists payouts_status_idx on public.payouts (status);

alter table public.order_escrows enable row level security;
alter table public.payouts enable row level security;
revoke all on table public.order_escrows from public, anon, authenticated;
revoke all on table public.payouts from public, anon, authenticated;
grant select on table public.order_escrows to authenticated;
grant select on table public.payouts to authenticated;

drop policy if exists order_escrows_select on public.order_escrows;
create policy order_escrows_select on public.order_escrows for select to authenticated
  using ((select public.is_platform_admin())
         or public.has_store_permission(store_id, 'orders.edit')
         or public.has_store_permission(store_id, 'stats.view'));

drop policy if exists payouts_select on public.payouts;
create policy payouts_select on public.payouts for select to authenticated
  using ((select public.is_platform_admin())
         or (store_id is not null and (public.has_store_permission(store_id, 'orders.edit')
                                       or public.has_store_permission(store_id, 'stats.view'))));

-- Limitation des appels du site (un passage toutes les 20 s au plus)
create table if not exists public.server_ticks (
  name text primary key,
  last_at timestamptz not null default '-infinity'
);
alter table public.server_ticks enable row level security;
revoke all on table public.server_ticks from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Outils internes
-- ---------------------------------------------------------------------
create or replace function public._money(p_amount numeric, p_currency text)
returns text
language sql
immutable
set search_path = ''
as $$
  select round(coalesce(p_amount, 0))::bigint::text || ' ' || case when p_currency = 'XAF' then 'FCFA' else coalesce(p_currency, '') end
$$;

create or replace function public._commission_percent_for(p_store_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.store_plan_code(p_store_id) = 'free'
              then least(greatest(public._setting_numeric('payments.free_commission_percent', 5), 0), 50)
              else 0 end
$$;

-- Versement au vendeur de ce qui lui revient et n'a pas encore été envoyé
create or replace function public._escrow_start_release(p_escrow_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.order_escrows%rowtype;
  a public.store_payout_accounts%rowtype;
  v_comm numeric;
  v_due numeric;
  v_sent numeric;
  v_pay numeric;
begin
  select * into e from public.order_escrows where id = p_escrow_id for update;
  if not found then raise exception 'not_found'; end if;
  if e.status in ('refunding', 'refunded') then raise exception 'invalid_transition'; end if;

  v_comm := round(e.held_amount * e.commission_percent / 100.0);
  v_due := greatest(floor(e.held_amount - e.provider_fees - v_comm), 0);
  select coalesce(sum(amount), 0) into v_sent
  from public.payouts where escrow_id = e.id and kind = 'vendor_release' and status <> 'cancelled';
  v_pay := v_due - v_sent;

  if v_pay > 0 then
    select * into a from public.store_payout_accounts where store_id = e.store_id;
    insert into public.payouts (reference, kind, escrow_id, store_id, order_id, amount, currency,
                                service, receiver, receiver_name, status)
    values ('VRS-' || public.random_code(10), 'vendor_release', e.id, e.store_id, e.order_id, v_pay, e.currency,
            a.service, a.phone, a.holder_name,
            case when a.store_id is null then 'waiting_account' else 'queued' end);
  end if;

  update public.order_escrows
  set status = case
        when exists (select 1 from public.payouts
                     where escrow_id = e.id and kind = 'vendor_release'
                       and status not in ('succeeded', 'cancelled')) then 'releasing'
        else 'released' end,
      commission_amount = v_comm,
      payout_amount = v_due,
      released_at = case
        when exists (select 1 from public.payouts
                     where escrow_id = e.id and kind = 'vendor_release'
                       and status not in ('succeeded', 'cancelled')) then null
        else coalesce(released_at, now()) end,
      updated_at = now()
  where id = e.id;

  if v_pay > 0 then
    insert into public.order_events (order_id, store_id, type, message)
    values (e.order_id, e.store_id, 'note',
            'Paiement en ligne libéré : ' || public._money(v_pay, e.currency) || ' à verser au vendeur'
            || case when e.provider_fees > 0 then ', après ' || public._money(e.provider_fees, e.currency) || ' de frais de paiement' else '' end
            || case when v_comm > 0 then ' et ' || public._money(v_comm, e.currency) || ' de commission' else '' end
            || case when a.store_id is null then '. Le vendeur doit enregistrer son numéro de versement.' else '.' end);
  end if;
end $$;

-- Remboursement au client de chaque paiement en ligne pas encore remboursé
create or replace function public._escrow_start_refund(p_escrow_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.order_escrows%rowtype;
  t public.transactions%rowtype;
  v_total numeric := 0;
begin
  select * into e from public.order_escrows where id = p_escrow_id for update;
  if not found then raise exception 'not_found'; end if;
  if e.status in ('releasing', 'released') then raise exception 'invalid_transition'; end if;

  for t in
    select tx.* from public.transactions tx
    where tx.order_id = e.order_id and tx.status = 'confirmed' and tx.provider <> 'manual'
      and not exists (select 1 from public.payouts p
                      where p.transaction_id = tx.id and p.kind = 'customer_refund' and p.status <> 'cancelled')
  loop
    insert into public.payouts (reference, kind, escrow_id, store_id, order_id, transaction_id, amount, currency,
                                service, receiver, status, last_error)
    values ('RMB-' || public.random_code(10), 'customer_refund', e.id, e.store_id, e.order_id, t.id, t.amount, t.currency,
            case t.method when 'mtn_momo' then 'MTN' when 'orange_money' then 'ORANGE' end,
            t.payer_phone,
            case when t.payer_phone is null or t.method not in ('mtn_momo', 'orange_money')
                 then 'needs_attention' else 'queued' end,
            case when t.payer_phone is null or t.method not in ('mtn_momo', 'orange_money')
                 then 'Numéro ou opérateur du client inconnu' end);
    v_total := v_total + t.amount;
  end loop;

  update public.order_escrows
  set status = case
        when exists (select 1 from public.payouts
                     where escrow_id = e.id and kind = 'customer_refund'
                       and status not in ('succeeded', 'cancelled')) then 'refunding'
        else 'refunded' end,
      refunded_at = case
        when exists (select 1 from public.payouts
                     where escrow_id = e.id and kind = 'customer_refund'
                       and status not in ('succeeded', 'cancelled')) then null
        else coalesce(refunded_at, now()) end,
      updated_at = now()
  where id = e.id;

  if v_total > 0 then
    insert into public.order_events (order_id, store_id, type, message)
    values (e.order_id, e.store_id, 'note',
            'Remboursement du client lancé (' || public._money(v_total, e.currency) || ')'
            || coalesce(' : ' || nullif(btrim(p_reason), ''), '') || '.');
  end if;
end $$;

-- Enregistre un paiement en ligne confirmé dans le séquestre de la commande
create or replace function public._escrow_add_payment(p_tx_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.transactions%rowtype;
  o public.orders%rowtype;
  e public.order_escrows%rowtype;
begin
  select * into t from public.transactions where id = p_tx_id;
  if not found or t.order_id is null or t.status <> 'confirmed' or t.provider = 'manual' then return; end if;
  select * into o from public.orders where id = t.order_id;

  insert into public.order_escrows (order_id, store_id, currency, commission_percent)
  values (o.id, o.store_id, o.currency, public._commission_percent_for(o.store_id))
  on conflict (order_id) do nothing;

  update public.order_escrows
  set held_amount = held_amount + t.amount,
      provider_fees = provider_fees + coalesce(t.provider_fee, 0),
      updated_at = now()
  where order_id = o.id
  returning * into e;

  -- Paiement reçu après la livraison : le délai part de la livraison
  if o.status = 'delivered' and e.delivered_at is null then
    update public.order_escrows
    set delivered_at = coalesce(o.delivered_at, now()),
        release_after = greatest(coalesce(o.delivered_at, now())
                                 + public._setting_numeric('payments.escrow_hours', 48) * interval '1 hour',
                                 now() + interval '1 hour'),
        updated_at = now()
    where id = e.id;
  end if;

  if o.status = 'cancelled' or e.status in ('refunding', 'refunded') then
    perform public._escrow_start_refund(e.id, 'paiement reçu pour une commande annulée');
  elsif e.status in ('releasing', 'released') then
    perform public._escrow_start_release(e.id);
  end if;
end $$;

-- Un versement a abouti : met à jour la commande et le séquestre
create or replace function public._payout_finalize(p_payout_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payouts%rowtype;
  e public.order_escrows%rowtype;
begin
  select * into p from public.payouts where id = p_payout_id;
  if not found or p.status <> 'succeeded' then return; end if;

  if p.kind = 'customer_refund' and p.transaction_id is not null then
    update public.transactions
    set status = 'refunded',
        notes = coalesce(notes || ' · ', '') || 'remboursé (' || p.reference || ')'
    where id = p.transaction_id and status = 'confirmed';
    if p.order_id is not null then perform public._refresh_payment_status(p.order_id, null); end if;
  end if;

  if p.escrow_id is null then return; end if;
  select * into e from public.order_escrows where id = p.escrow_id for update;
  if exists (select 1 from public.payouts
             where escrow_id = e.id and kind = p.kind and status not in ('succeeded', 'cancelled')) then
    return;
  end if;

  if p.kind = 'vendor_release' and e.status = 'releasing' then
    update public.order_escrows set status = 'released', released_at = now(), updated_at = now() where id = e.id;
    insert into public.order_events (order_id, store_id, type, message)
    values (e.order_id, e.store_id, 'note',
            'Versement effectué au vendeur : ' || public._money(e.payout_amount, e.currency) || '.');
  elsif p.kind = 'customer_refund' and e.status = 'refunding' then
    update public.order_escrows set status = 'refunded', refunded_at = now(), updated_at = now() where id = e.id;
    insert into public.order_events (order_id, store_id, type, message)
    values (e.order_id, e.store_id, 'note',
            'Client remboursé : ' || public._money(e.held_amount, e.currency) || '.');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Paiement confirmé : passe par le séquestre (remplace la note « à rembourser »)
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
  end if;

  -- L'argent est mis de côté pour le vendeur (ou remboursé si la commande est annulée)
  perform public._escrow_add_payment(v_tx.id);

  select coalesce(sum(amount) filter (where status = 'confirmed'), 0) into v_paid
  from public.transactions where order_id = v_order.id;
  if v_paid > v_order.total then
    insert into public.order_events (order_id, store_id, type, message)
    values (v_order.id, v_order.store_id, 'note',
            'Trop-perçu de ' || public._money(v_paid - v_order.total, v_order.currency) || ' : à rembourser au client.');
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
-- Livraison et annulation : démarrent le délai ou le remboursement
-- ---------------------------------------------------------------------
create or replace function public.orders_escrow_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.order_escrows%rowtype;
begin
  if new.status is not distinct from old.status then return null; end if;
  select * into e from public.order_escrows where order_id = new.id;
  if not found then return null; end if;

  if new.status = 'delivered' and e.status = 'held' and e.delivered_at is null then
    update public.order_escrows
    set delivered_at = coalesce(new.delivered_at, now()),
        release_after = coalesce(new.delivered_at, now())
                        + public._setting_numeric('payments.escrow_hours', 48) * interval '1 hour',
        updated_at = now()
    where id = e.id;
  elsif new.status = 'cancelled' and e.status in ('held', 'refund_requested', 'disputed') then
    perform public._escrow_start_refund(e.id, 'commande annulée');
  end if;
  return null;
end $$;

drop trigger if exists orders_escrow_sync on public.orders;
create trigger orders_escrow_sync
  after update of status on public.orders
  for each row execute function public.orders_escrow_sync();

-- ---------------------------------------------------------------------
-- Actions du client (page de suivi, lien secret de la commande)
-- ---------------------------------------------------------------------
create or replace function public.confirm_order_received(p_token text)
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
  if o.status <> 'delivered' then raise exception 'order_not_delivered'; end if;

  if o.current_job_id is not null then
    select tracking_token into v_job_token from public.delivery_jobs where id = o.current_job_id;
    if v_job_token is not null then perform public.confirm_delivery_receipt(v_job_token); end if;
  end if;

  select * into e from public.order_escrows where order_id = o.id for update;
  if found and e.status in ('held', 'refund_requested', 'disputed') then
    update public.order_escrows set buyer_confirmed_at = now(), updated_at = now() where id = e.id;
    insert into public.order_events (order_id, store_id, type, message)
    values (o.id, o.store_id, 'note', 'Le client a confirmé avoir bien reçu sa commande.');
    perform public._escrow_start_release(e.id);
    perform public.log_activity('escrow.buyer_confirmed', o.store_id, 'order', o.id::text, '{}'::jsonb);
  end if;

  return jsonb_build_object('status', coalesce((select status from public.order_escrows where order_id = o.id), 'none'));
end $$;

create or replace function public.request_order_refund(p_token text, p_reason text)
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
  if o.status <> 'delivered' then raise exception 'order_not_delivered'; end if;
  if e.status <> 'held' then raise exception 'refund_not_possible'; end if;
  if e.release_after is not null and e.release_after < now() then raise exception 'refund_window_closed'; end if;
  if char_length(v_reason) < 5 then raise exception 'reason_required'; end if;

  update public.order_escrows
  set status = 'refund_requested',
      refund_reason = left(v_reason, 1000),
      refund_requested_at = now(),
      updated_at = now()
  where id = e.id;
  insert into public.order_events (order_id, store_id, type, message)
  values (o.id, o.store_id, 'note', 'Le client demande un remboursement : ' || left(v_reason, 1000));
  perform public.log_activity('escrow.refund_requested', o.store_id, 'order', o.id::text,
    jsonb_build_object('reason', left(v_reason, 300)));
  return jsonb_build_object('status', 'refund_requested');
end $$;

-- ---------------------------------------------------------------------
-- Réponse du vendeur et décision de l'administrateur
-- ---------------------------------------------------------------------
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
  else
    perform public._escrow_start_release(e.id);
  end if;
  perform public.log_activity('admin.escrow_' || p_decision, e.store_id, 'order', e.order_id::text,
    jsonb_build_object('note', left(v_note, 300)));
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
  if p.kind = 'vendor_release' then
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
-- Numéro de versement (propriétaire de la boutique)
-- ---------------------------------------------------------------------
create or replace function public.get_store_payout_account(p_store_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.store_payout_accounts%rowtype;
begin
  if not (public.is_store_owner(p_store_id) or public.is_platform_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into a from public.store_payout_accounts where store_id = p_store_id;
  if not found then return null; end if;
  return jsonb_build_object('service', a.service, 'phone', a.phone, 'holder_name', a.holder_name, 'updated_at', a.updated_at);
end $$;

create or replace function public.set_store_payout_account(p_store_id uuid, p_service text, p_phone text, p_holder_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := public.normalize_phone(p_phone);
  v_name text := btrim(coalesce(p_holder_name, ''));
  v_local text;
begin
  if not public.is_store_owner(p_store_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_service not in ('MTN', 'ORANGE') then raise exception 'invalid_input'; end if;
  v_local := regexp_replace(coalesce(v_phone, ''), '^\+?237', '');
  if v_local !~ '^6[0-9]{8}$' then raise exception 'invalid_phone'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'invalid_input'; end if;

  insert into public.store_payout_accounts (store_id, service, phone, holder_name, updated_by, updated_at)
  values (p_store_id, p_service, '+237' || v_local, v_name, (select auth.uid()), now())
  on conflict (store_id) do update
    set service = excluded.service, phone = excluded.phone, holder_name = excluded.holder_name,
        updated_by = excluded.updated_by, updated_at = now();

  -- Les versements qui attendaient un numéro partent
  update public.payouts
  set service = p_service, receiver = '+237' || v_local, receiver_name = v_name,
      status = 'queued', next_attempt_at = now(), updated_at = now()
  where store_id = p_store_id and kind = 'vendor_release' and status = 'waiting_account';

  perform public.log_activity('store.payout_account_updated', p_store_id, 'store', p_store_id::text,
    jsonb_build_object('service', p_service, 'phone_end', right(v_local, 3)));
end $$;

-- ---------------------------------------------------------------------
-- Suivi de commande : état du séquestre pour le client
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
      'can_confirm', o.status = 'delivered' and e.status in ('held', 'refund_requested', 'disputed'),
      'can_request_refund', o.status = 'delivered' and e.status = 'held'
                            and (e.release_after is null or e.release_after > now()));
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
-- Tâches planifiées
-- ---------------------------------------------------------------------
create or replace function public.process_escrows()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
  v_hours numeric := public._setting_numeric('payments.escrow_hours', 48);
begin
  -- Délai écoulé sans réclamation : le vendeur est payé
  for r in
    select id from public.order_escrows
    where status = 'held' and release_after is not null and release_after <= now()
    order by release_after
    limit 200
    for update skip locked
  loop
    perform public._escrow_start_release(r.id);
    n := n + 1;
  end loop;

  -- Le vendeur n'a pas répondu à une demande de remboursement : l'administrateur tranche
  for r in
    select id, order_id, store_id from public.order_escrows
    where status = 'refund_requested' and refund_requested_at <= now() - v_hours * interval '1 hour'
    limit 200
    for update skip locked
  loop
    update public.order_escrows set status = 'disputed', updated_at = now() where id = r.id;
    insert into public.order_events (order_id, store_id, type, message)
    values (r.order_id, r.store_id, 'note',
            'La boutique n''a pas répondu à la demande de remboursement : l''administrateur va trancher.');
    n := n + 1;
  end loop;
  return n;
end $$;

-- Prévient le site qu'il y a des versements à envoyer ou des paiements à vérifier
create extension if not exists pg_net;

create or replace function public.payments_tick()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := public._setting_text('payments.tick_url');
begin
  if v_url is null or v_url !~ '^https://' then return false; end if;
  if not (
    exists (select 1 from public.payouts
            where (status in ('queued', 'failed') and next_attempt_at <= now())
               or status = 'pending'
               or (status = 'processing' and claimed_at < now() - interval '10 minutes'))
    or exists (select 1 from public.transactions
               where provider = 'mesomb' and status = 'pending'
                 and created_at between now() - interval '3 hours' and now() - interval '1 minute')
    or exists (select 1 from public.store_subscriptions
               where provider = 'mesomb' and status = 'pending'
                 and created_at between now() - interval '3 hours' and now() - interval '1 minute')
  ) then
    return false;
  end if;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 60000
  );
  return true;
end $$;

select cron.schedule('relais-process-escrows', '*/5 * * * *', 'select public.process_escrows()');
select cron.schedule('relais-payments-tick', '*/2 * * * *', 'select public.payments_tick()');

-- ---------------------------------------------------------------------
-- Fonctions du serveur du site (protégées par le secret de paiement)
-- ---------------------------------------------------------------------
create or replace function public.server_tick_begin(p_secret text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  perform public._require_payments_secret(p_secret);
  insert into public.server_ticks (name) values ('payments') on conflict (name) do nothing;
  update public.server_ticks set last_at = now()
  where name = 'payments' and last_at < now() - interval '20 seconds'
  returning true into v_ok;
  return coalesce(v_ok, false);
end $$;

-- Prend en charge des versements à envoyer (verrou : un seul serveur à la fois par versement)
create or replace function public.server_claim_payouts(p_secret text, p_limit integer default 10)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_out jsonb;
begin
  perform public._require_payments_secret(p_secret);
  with c as (
    select id from public.payouts
    where status in ('queued', 'failed') and next_attempt_at <= now()
      and receiver is not null and service is not null
    order by created_at
    limit least(greatest(coalesce(p_limit, 10), 1), 20)
    for update skip locked
  ), u as (
    update public.payouts p
    set status = 'processing', claimed_at = now(), attempts = p.attempts + 1,
        provider_trx_id = p.reference || '-' || (p.attempts + 1), updated_at = now()
    from c where p.id = c.id
    returning p.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', u.id, 'reference', u.reference, 'trx_id', u.provider_trx_id, 'kind', u.kind,
           'amount', u.amount, 'currency', u.currency, 'service', u.service,
           'receiver', u.receiver, 'receiver_name', u.receiver_name, 'attempts', u.attempts,
           'order_reference', (select o.reference from public.orders o where o.id = u.order_id))), '[]'::jsonb)
    into v_out
  from u;
  return v_out;
end $$;

create or replace function public.server_payouts_to_check(p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_payments_secret(p_secret);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'trx_id', provider_trx_id, 'status', status,
                                        'claimed_at', claimed_at, 'attempts', attempts))
    from (
      select * from public.payouts
      where provider_trx_id is not null
        and ((status = 'pending' and updated_at < now() - interval '20 seconds')
             or (status = 'processing' and claimed_at < now() - interval '10 minutes'))
      order by updated_at
      limit 30
    ) x), '[]'::jsonb);
end $$;

create or replace function public.server_payout_result(
  p_secret text,
  p_payout_id uuid,
  p_status text,
  p_provider_reference text default null,
  p_fee numeric default null,
  p_error text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payouts%rowtype;
begin
  perform public._require_payments_secret(p_secret);
  if p_status not in ('pending', 'succeeded', 'failed') then raise exception 'invalid_input'; end if;
  select * into p from public.payouts where id = p_payout_id for update;
  if not found then raise exception 'not_found'; end if;
  if p.status not in ('processing', 'pending') then return p.status; end if;

  if p_status = 'succeeded' then
    update public.payouts
    set status = 'succeeded', completed_at = now(), updated_at = now(), last_error = null,
        provider_reference = coalesce(left(p_provider_reference, 120), provider_reference),
        provider_fee = coalesce(p_fee, 0)
    where id = p.id;
    perform public._payout_finalize(p.id);
    perform public.log_activity('payout.succeeded', p.store_id, 'payout', p.reference,
      jsonb_build_object('kind', p.kind, 'amount', p.amount));
    return 'succeeded';
  elsif p_status = 'pending' then
    update public.payouts
    set status = 'pending', updated_at = now(),
        provider_reference = coalesce(left(p_provider_reference, 120), provider_reference)
    where id = p.id;
    return 'pending';
  else
    update public.payouts
    set status = case when p.attempts >= 6 then 'needs_attention' else 'failed' end,
        next_attempt_at = now() + greatest(p.attempts, 1) * interval '30 minutes',
        last_error = left(coalesce(p_error, 'échec'), 500),
        updated_at = now()
    where id = p.id;
    return case when p.attempts >= 6 then 'needs_attention' else 'failed' end;
  end if;
end $$;

-- Paiements de commandes restés en attente (client parti avant la fin)
create or replace function public.server_pending_collections(p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_payments_secret(p_secret);
  return coalesce((
    select jsonb_agg(jsonb_build_object('reference', provider_reference, 'amount', amount))
    from (
      select provider_reference, amount from public.transactions
      where provider = 'mesomb' and status = 'pending'
        and created_at between now() - interval '3 hours' and now() - interval '30 seconds'
      order by created_at
      limit 30
    ) x), '[]'::jsonb);
end $$;

-- Confirmation d'un paiement de commande, avec les frais réels de l'agrégateur
drop function if exists public.server_confirm_online_payment(text, text, boolean, numeric, text);
create or replace function public.server_confirm_online_payment(
  p_secret text,
  p_any_reference text,
  p_succeeded boolean,
  p_amount numeric default null,
  p_provider_reference text default null,
  p_fee numeric default null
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
  if p_succeeded and p_fee is not null and p_fee >= 0 and t.status = 'pending' then
    update public.transactions set provider_fee = least(p_fee, amount) where id = t.id;
  end if;
  return public.confirm_online_payment(t.provider_reference, p_succeeded, p_amount,
                                       coalesce(p_provider_reference, t.external_reference));
end $$;

-- ---------------------------------------------------------------------
-- Abonnements payés en ligne
-- ---------------------------------------------------------------------
create or replace function public.start_subscription_payment(
  p_store_id uuid,
  p_plan_code text,
  p_months integer,
  p_method public.payment_method,
  p_payer_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans%rowtype;
  v_phone text := public.normalize_phone(p_payer_phone);
  v_sub public.store_subscriptions%rowtype;
begin
  if not public.is_store_owner(p_store_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_plan from public.plans where code = p_plan_code and is_public;
  if not found or v_plan.price_monthly <= 0 then raise exception 'invalid_plan'; end if;
  if p_months not in (1, 3, 6, 12) then raise exception 'invalid_months'; end if;
  if p_method not in ('orange_money', 'mtn_momo') then raise exception 'invalid_payment_method'; end if;
  if regexp_replace(coalesce(v_phone, ''), '^\+?237', '') !~ '^6[0-9]{8}$' then raise exception 'invalid_phone'; end if;

  -- Une tentative en ligne abandonnée depuis plus de 20 minutes ne bloque plus
  update public.store_subscriptions
  set status = 'cancelled', admin_note = coalesce(admin_note, 'Paiement en ligne non abouti')
  where store_id = p_store_id and status = 'pending' and provider = 'mesomb'
    and created_at < now() - interval '20 minutes';
  if exists (select 1 from public.store_subscriptions where store_id = p_store_id and status = 'pending') then
    raise exception 'subscription_pending_exists';
  end if;
  if (select count(*) from public.store_subscriptions
      where store_id = p_store_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many_requests';
  end if;

  insert into public.store_subscriptions (store_id, plan_code, months, amount, currency, payment_method,
                                          payer_phone, provider, requested_by)
  values (p_store_id, v_plan.code, p_months, v_plan.price_monthly * p_months, v_plan.currency, p_method,
          '+237' || regexp_replace(v_phone, '^\+?237', ''), 'mesomb', (select auth.uid()))
  returning * into v_sub;

  perform public.log_activity('subscription.payment_started', p_store_id, 'subscription', v_sub.reference,
    jsonb_build_object('plan', v_plan.code, 'months', p_months, 'amount', v_sub.amount));
  return jsonb_build_object('reference', v_sub.reference, 'amount', v_sub.amount, 'currency', v_sub.currency,
                            'payer_phone', v_sub.payer_phone, 'plan', v_sub.plan_code, 'months', v_sub.months);
end $$;

create or replace function public.server_get_subscription_payment(p_secret text, p_reference text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.store_subscriptions%rowtype;
begin
  perform public._require_payments_secret(p_secret);
  select * into s from public.store_subscriptions where reference = p_reference and provider = 'mesomb';
  if not found then return null; end if;
  return jsonb_build_object('reference', s.reference, 'amount', s.amount, 'status', s.status,
                            'store_id', s.store_id, 'created_at', s.created_at);
end $$;

create or replace function public.server_pending_subscription_payments(p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public._require_payments_secret(p_secret);
  return coalesce((
    select jsonb_agg(jsonb_build_object('reference', reference, 'amount', amount))
    from (
      select reference, amount from public.store_subscriptions
      where provider = 'mesomb' and status = 'pending'
        and created_at between now() - interval '3 hours' and now() - interval '30 seconds'
      order by created_at
      limit 30
    ) x), '[]'::jsonb);
end $$;

create or replace function public.server_confirm_subscription_payment(
  p_secret text,
  p_reference text,
  p_succeeded boolean,
  p_amount numeric default null,
  p_fee numeric default null,
  p_provider_reference text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.store_subscriptions%rowtype;
  v_start timestamptz;
begin
  perform public._require_payments_secret(p_secret);
  select * into s from public.store_subscriptions where reference = p_reference and provider = 'mesomb' for update;
  if not found then raise exception 'not_found'; end if;
  if s.paid_at is not null or s.status <> 'pending' then
    -- Paiement arrivé après l'abandon de la demande : on l'active quand même
    if p_succeeded and s.paid_at is null and s.status = 'cancelled' then
      null;
    else
      return s.status::text;
    end if;
  end if;

  if not p_succeeded then
    update public.store_subscriptions
    set status = 'cancelled', admin_note = coalesce(admin_note, 'Paiement en ligne non abouti')
    where id = s.id;
    return 'cancelled';
  end if;

  if p_amount is not null and p_amount < s.amount then raise exception 'amount_mismatch'; end if;

  select greatest(now(), coalesce(max(ends_at), now())) into v_start
  from public.store_subscriptions
  where store_id = s.store_id and plan_code = s.plan_code and status = 'active' and ends_at > now();

  update public.store_subscriptions
  set status = 'active', starts_at = v_start, ends_at = v_start + make_interval(months => s.months),
      paid_at = now(), provider_fee = least(coalesce(p_fee, 0), s.amount),
      external_reference = left(p_provider_reference, 120),
      admin_note = 'Payé en ligne', reviewed_at = now()
  where id = s.id;

  perform public.log_activity('subscription.paid_online', s.store_id, 'subscription', s.reference,
    jsonb_build_object('plan', s.plan_code, 'months', s.months, 'amount', s.amount, 'fee', p_fee));
  return 'active';
end $$;

-- ---------------------------------------------------------------------
-- Vue d'ensemble pour l'administrateur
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
  v_held numeric; v_to_send numeric; v_comm numeric;
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;

  select coalesce(sum(amount), 0), coalesce(sum(provider_fee), 0) into v_orders, v_orders_fees
  from public.transactions where provider = 'mesomb' and status in ('confirmed', 'refunded');

  select coalesce(sum(amount), 0), coalesce(sum(provider_fee), 0) into v_subs, v_subs_fees
  from public.store_subscriptions where provider = 'mesomb' and paid_at is not null;

  select coalesce(sum(amount) filter (where kind = 'vendor_release'), 0),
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

  return jsonb_build_object(
    'orders_collected', v_orders,
    'orders_fees', v_orders_fees,
    'subscriptions_collected', v_subs,
    'subscriptions_fees', v_subs_fees,
    'paid_to_vendors', v_vendors,
    'refunded_to_customers', v_refunds,
    'payout_fees', v_payout_fees,
    'commissions', v_comm,
    'expected_balance', v_orders - v_orders_fees + v_subs - v_subs_fees - v_vendors - v_refunds - v_payout_fees,
    'reserved', v_held + v_to_send,
    'held', v_held,
    'to_send', v_to_send,
    'platform_share', v_orders - v_orders_fees + v_subs - v_subs_fees - v_vendors - v_refunds - v_payout_fees - v_held - v_to_send,
    'disputes', (select count(*) from public.order_escrows where status in ('refund_requested', 'disputed')),
    'payouts_attention', (select count(*) from public.payouts where status in ('needs_attention', 'waiting_account'))
  );
end $$;

-- ---------------------------------------------------------------------
-- Paiement en ligne ouvert à toutes les boutiques (l'argent est protégé)
-- L'administrateur peut toujours le couper boutique par boutique.
-- ---------------------------------------------------------------------
alter table public.stores alter column online_payments_allowed set default true;
update public.stores set online_payments_allowed = true where online_payments_allowed = false;

-- ---------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------
revoke all on function public._setting_numeric(text, numeric) from public, anon, authenticated;
revoke all on function public._setting_text(text) from public, anon, authenticated;
revoke all on function public._money(numeric, text) from public, anon, authenticated;
revoke all on function public._commission_percent_for(uuid) from public, anon, authenticated;
revoke all on function public._escrow_start_release(uuid) from public, anon, authenticated;
revoke all on function public._escrow_start_refund(uuid, text) from public, anon, authenticated;
revoke all on function public._escrow_add_payment(uuid) from public, anon, authenticated;
revoke all on function public._payout_finalize(uuid) from public, anon, authenticated;
revoke all on function public.orders_escrow_sync() from public, anon, authenticated;
revoke all on function public.process_escrows() from public, anon, authenticated;
revoke all on function public.payments_tick() from public, anon, authenticated;
revoke all on function public.confirm_online_payment(text, boolean, numeric, text) from public, anon, authenticated;

revoke all on function public.confirm_order_received(text) from public;
revoke all on function public.request_order_refund(text, text) from public;
grant execute on function public.confirm_order_received(text) to anon, authenticated;
grant execute on function public.request_order_refund(text, text) to anon, authenticated;

revoke all on function public.vendor_respond_refund(uuid, boolean, text) from public, anon;
revoke all on function public.admin_resolve_escrow(uuid, text, text) from public, anon;
revoke all on function public.admin_retry_payout(uuid) from public, anon;
revoke all on function public.admin_payments_overview() from public, anon;
revoke all on function public.get_store_payout_account(uuid) from public, anon;
revoke all on function public.set_store_payout_account(uuid, text, text, text) from public, anon;
revoke all on function public.start_subscription_payment(uuid, text, integer, public.payment_method, text) from public, anon;
grant execute on function public.vendor_respond_refund(uuid, boolean, text) to authenticated;
grant execute on function public.admin_resolve_escrow(uuid, text, text) to authenticated;
grant execute on function public.admin_retry_payout(uuid) to authenticated;
grant execute on function public.admin_payments_overview() to authenticated;
grant execute on function public.get_store_payout_account(uuid) to authenticated;
grant execute on function public.set_store_payout_account(uuid, text, text, text) to authenticated;
grant execute on function public.start_subscription_payment(uuid, text, integer, public.payment_method, text) to authenticated;

revoke all on function public.server_tick_begin(text) from public;
revoke all on function public.server_claim_payouts(text, integer) from public;
revoke all on function public.server_payouts_to_check(text) from public;
revoke all on function public.server_payout_result(text, uuid, text, text, numeric, text) from public;
revoke all on function public.server_pending_collections(text) from public;
revoke all on function public.server_confirm_online_payment(text, text, boolean, numeric, text, numeric) from public;
revoke all on function public.server_get_subscription_payment(text, text) from public;
revoke all on function public.server_pending_subscription_payments(text) from public;
revoke all on function public.server_confirm_subscription_payment(text, text, boolean, numeric, numeric, text) from public;
grant execute on function public.server_tick_begin(text) to anon, authenticated, service_role;
grant execute on function public.server_claim_payouts(text, integer) to anon, authenticated, service_role;
grant execute on function public.server_payouts_to_check(text) to anon, authenticated, service_role;
grant execute on function public.server_payout_result(text, uuid, text, text, numeric, text) to anon, authenticated, service_role;
grant execute on function public.server_pending_collections(text) to anon, authenticated, service_role;
grant execute on function public.server_confirm_online_payment(text, text, boolean, numeric, text, numeric) to anon, authenticated, service_role;
grant execute on function public.server_get_subscription_payment(text, text) to anon, authenticated, service_role;
grant execute on function public.server_pending_subscription_payments(text) to anon, authenticated, service_role;
grant execute on function public.server_confirm_subscription_payment(text, text, boolean, numeric, numeric, text) to anon, authenticated, service_role;
