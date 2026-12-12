import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { env } from "@/lib/env";
import { serverEnv, onlinePaymentsEnabled } from "@/lib/server-env";
import { collect, deposit, localNumber, lookup, type MesombService, type RemoteTransaction } from "@/lib/payments/mesomb";
import type { PaymentMethod } from "@/types/domain";

/**
 * Paiement Mobile Money en ligne (MeSomb) et argent bloqué jusqu'à la réception.
 *
 * Le serveur n'utilise pas la clé service_role : les fonctions SQL server_*
 * vérifient le secret de paiement (dont seule l'empreinte est en base).
 * Un paiement n'est jamais confirmé sur la seule foi d'un message reçu :
 * l'état est toujours relu chez MeSomb avec notre propre référence.
 *
 * Les décisions sur l'argent (bloquer, libérer, rembourser) sont prises par
 * la base ; ce module ne fait qu'exécuter les versements qu'elle prépare.
 */
const PROVIDER = "mesomb";

function db() {
  return createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
const secret = () => serverEnv.paymentsServerSecret;

/** La base reconnaît-elle le secret de ce serveur ? (voir « Connecter le paiement en ligne ») */
export async function paymentsLinked(): Promise<boolean> {
  if (!onlinePaymentsEnabled) return false;
  const { data, error } = await db().rpc("server_payments_ready", { p_secret: secret() });
  return !error && data === true;
}

export type StartResult = { kind: "push_sent"; amount: number; currency: string } | { kind: "error"; error: string };
export type PaymentState = "confirmed" | "failed" | "pending" | "none";

/** Message lisible à partir d'un refus de MeSomb (sinon un message générique). */
function providerError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("insufficient") || m.includes("insuffisant")) return "payer_insufficient_balance";
  if (m.includes("invalid_phone") || m.includes("phone") || m.includes("numéro") || m.includes("number")) return "invalid_phone";
  if (m.includes("limit") || m.includes("plafond")) return "provider_limit_reached";
  return "provider_unavailable";
}

// ---------------------------------------------------------------------------
// Commandes
// ---------------------------------------------------------------------------

/**
 * Lance un paiement de commande. `buyerKeyHash` est l'empreinte de la clé
 * remise au navigateur qui paie : elle ne donnera le droit de confirmer la
 * réception (ou de signaler un problème) que si ce paiement-là aboutit.
 */
export async function startOrderPayment(input: {
  token: string;
  method: PaymentMethod;
  phone: string;
  buyerKeyHash?: string;
}): Promise<StartResult> {
  if (!onlinePaymentsEnabled) return { kind: "error", error: "invalid_provider" };
  const payer = localNumber(input.phone);
  if (!payer) return { kind: "error", error: "invalid_phone" };
  const supabase = db();

  const { data, error } = await supabase.rpc("server_create_online_payment", {
    p_secret: secret(),
    p_tracking_token: input.token,
    p_provider: PROVIDER,
    p_method: input.method,
    p_payer_phone: payer,
  });
  if (error || !data) return { kind: "error", error: error?.message ?? "payment_failed" };
  const p = data as { transaction_id: string; reference: string; amount: number; currency: string; order_reference: string };
  const amount = Number(p.amount);

  if (input.buyerKeyHash && p.transaction_id) {
    // Sans cette clé, le client ne pourrait pas confirmer la réception : la boutique serait payée à la fin du délai.
    await supabase.rpc("server_add_buyer_key", {
      p_secret: secret(),
      p_transaction_id: p.transaction_id,
      p_key_hash: input.buyerKeyHash,
    });
  }

  const res = await collect({
    amount,
    method: input.method,
    payer,
    reference: p.reference,
    description: `Commande ${p.order_reference}`,
  });
  if (!res.ok) {
    await supabase.rpc("server_confirm_online_payment", { p_secret: secret(), p_any_reference: p.reference, p_succeeded: false });
    return { kind: "error", error: providerError(res.error) };
  }
  if (res.remote.pk) {
    await supabase.rpc("server_set_payment_external_reference", {
      p_secret: secret(),
      p_reference: p.reference,
      p_external_reference: res.remote.pk,
    });
  }
  if (res.remote.status !== "pending") await applyCollection(p.reference, res.remote);
  if (res.remote.status === "failed") return { kind: "error", error: "payment_failed" };
  return { kind: "push_sent", amount, currency: p.currency };
}

/** Enregistre l'issue d'un encaissement de commande. */
async function applyCollection(reference: string, remote: RemoteTransaction): Promise<PaymentState> {
  if (remote.status === "pending") return "pending";
  const { error } = await db().rpc("server_confirm_online_payment", {
    p_secret: secret(),
    p_any_reference: reference,
    p_succeeded: remote.status === "succeeded",
    p_amount: remote.amount ?? undefined,
    p_provider_reference: remote.pk ?? undefined,
    p_fee: remote.fees ?? undefined,
  });
  if (error) return "pending";
  return remote.status === "succeeded" ? "confirmed" : "failed";
}

/** Relit un encaissement de commande chez MeSomb et l'enregistre s'il est terminé. */
async function settleCollection(reference: string): Promise<PaymentState> {
  const remote = await lookup(reference);
  if (!remote) return "pending";
  return applyCollection(reference, remote);
}

/** État du dernier paiement en ligne d'une commande (page de suivi). */
export async function checkOrderPayment(token: string): Promise<PaymentState> {
  if (!onlinePaymentsEnabled) return "none";
  const { data } = await db().rpc("server_latest_online_payment", { p_secret: secret(), p_tracking_token: token });
  if (!data) return "none";
  const p = data as { reference: string; status: string; created_at: string };
  if (p.status === "confirmed") return "confirmed";
  const state = await settleCollection(p.reference);
  if (state === "pending" && p.status !== "pending") return "failed";
  return state;
}

// ---------------------------------------------------------------------------
// Abonnements
// ---------------------------------------------------------------------------

/**
 * Lance le paiement d'un abonnement. `createRequest` crée la demande en base
 * avec la session du propriétaire (contrôle des droits côté SQL).
 */
export async function startSubscriptionPayment(input: {
  method: PaymentMethod;
  phone: string;
  createRequest: (payer: string) => Promise<{ reference: string; amount: number; currency: string } | { error: string }>;
}): Promise<StartResult & { reference?: string }> {
  if (!onlinePaymentsEnabled) return { kind: "error", error: "invalid_provider" };
  const payer = localNumber(input.phone);
  if (!payer) return { kind: "error", error: "invalid_phone" };
  const created = await input.createRequest(payer);
  if ("error" in created) return { kind: "error", error: created.error };

  const res = await collect({
    amount: Number(created.amount),
    method: input.method,
    payer,
    reference: created.reference,
    description: `Abonnement ${created.reference}`,
  });
  if (!res.ok) {
    await db().rpc("server_confirm_subscription_payment", { p_secret: secret(), p_reference: created.reference, p_succeeded: false });
    return { kind: "error", error: providerError(res.error) };
  }
  if (res.remote.status !== "pending") await applySubscription(created.reference, res.remote);
  if (res.remote.status === "failed") return { kind: "error", error: "payment_failed" };
  return { kind: "push_sent", amount: Number(created.amount), currency: created.currency, reference: created.reference };
}

async function applySubscription(reference: string, remote: RemoteTransaction): Promise<PaymentState> {
  if (remote.status === "pending") return "pending";
  const { data, error } = await db().rpc("server_confirm_subscription_payment", {
    p_secret: secret(),
    p_reference: reference,
    p_succeeded: remote.status === "succeeded",
    p_amount: remote.amount ?? undefined,
    p_fee: remote.fees ?? undefined,
    p_provider_reference: remote.pk ?? undefined,
  });
  if (error) return "pending";
  return data === "active" ? "confirmed" : "failed";
}

/** État d'un paiement d'abonnement (le propriétaire a déjà été vérifié par l'appelant). */
export async function checkSubscriptionPayment(reference: string): Promise<PaymentState> {
  if (!onlinePaymentsEnabled) return "none";
  const { data } = await db().rpc("server_get_subscription_payment", { p_secret: secret(), p_reference: reference });
  if (!data) return "none";
  const s = data as { status: string };
  if (s.status === "active") return "confirmed";
  if (s.status !== "pending" && s.status !== "cancelled") return "failed";
  const remote = await lookup(reference);
  if (!remote) return s.status === "pending" ? "pending" : "failed";
  const state = await applySubscription(reference, remote);
  if (state === "pending" && s.status !== "pending") return "failed";
  return state;
}

// ---------------------------------------------------------------------------
// Passage automatique : versements, remboursements, paiements restés en attente
// ---------------------------------------------------------------------------

type ClaimedPayout = {
  id: string;
  trx_id: string;
  kind: "vendor_release" | "vendor_withdrawal" | "customer_refund";
  amount: number;
  service: MesombService;
  receiver: string;
};
type PayoutToCheck = { id: string; trx_id: string; status: "pending" | "processing" };

async function reportPayout(id: string, status: "pending" | "succeeded" | "failed", extra: { pk?: string | null; fee?: number | null; error?: string } = {}) {
  await db().rpc("server_payout_result", {
    p_secret: secret(),
    p_payout_id: id,
    p_status: status,
    p_provider_reference: extra.pk ?? undefined,
    p_fee: extra.fee ?? undefined,
    p_error: extra.error ?? undefined,
  });
}

export type TickReport = {
  ran: boolean;
  reason?: string;
  collections: number;
  subscriptions: number;
  checked: number;
  sent: number;
  failed: number;
};

/**
 * Un passage de traitement. Appelé par la base toutes les deux minutes quand
 * il y a du travail, et après chaque action qui libère ou rembourse de l'argent.
 * Sans danger si plusieurs passages se chevauchent : la base réserve chaque
 * versement à un seul passage et n'en lance un nouveau que toutes les 20 s.
 */
export async function runPaymentsTick(): Promise<TickReport> {
  const report: TickReport = { ran: false, collections: 0, subscriptions: 0, checked: 0, sent: 0, failed: 0 };
  if (!onlinePaymentsEnabled) return { ...report, reason: "disabled" };
  const supabase = db();
  const { data: allowed, error } = await supabase.rpc("server_tick_begin", { p_secret: secret() });
  if (error) return { ...report, reason: "not_linked" };
  if (!allowed) return { ...report, reason: "throttled" };
  report.ran = true;

  // 1. Paiements de commandes et d'abonnements restés en attente (client parti trop tôt)
  const { data: collections } = await supabase.rpc("server_pending_collections", { p_secret: secret() });
  for (const c of (collections ?? []) as { reference: string }[]) {
    if ((await settleCollection(c.reference)) !== "pending") report.collections++;
  }
  const { data: subs } = await supabase.rpc("server_pending_subscription_payments", { p_secret: secret() });
  for (const s of (subs ?? []) as { reference: string }[]) {
    const remote = await lookup(s.reference);
    if (remote && (await applySubscription(s.reference, remote)) !== "pending") report.subscriptions++;
  }

  // 2. Versements déjà envoyés dont l'issue n'est pas encore connue
  const { data: toCheck } = await supabase.rpc("server_payouts_to_check", { p_secret: secret() });
  for (const p of (toCheck ?? []) as PayoutToCheck[]) {
    const remote = await lookup(p.trx_id);
    if (remote === undefined) continue; // MeSomb injoignable : on réessaiera
    report.checked++;
    if (remote === null) {
      // Aucune trace chez MeSomb d'un envoi interrompu : il peut repartir sans risque de double versement.
      if (p.status === "processing") await reportPayout(p.id, "failed", { error: "Envoi interrompu, aucune trace chez MeSomb" });
      continue;
    }
    if (remote.status === "succeeded") await reportPayout(p.id, "succeeded", { pk: remote.pk, fee: remote.fees });
    else if (remote.status === "failed") await reportPayout(p.id, "failed", { error: "Refusé par l'opérateur" });
    else if (p.status === "processing") await reportPayout(p.id, "pending", { pk: remote.pk });
  }

  // 3. Nouveaux versements : retraits des vendeurs et remboursements des clients
  const { data: claimed } = await supabase.rpc("server_claim_payouts", { p_secret: secret(), p_limit: 10 });
  for (const p of (claimed ?? []) as ClaimedPayout[]) {
    const res = await deposit({ amount: Number(p.amount), service: p.service, receiver: p.receiver, reference: p.trx_id });
    if (!res.ok) {
      // Issue inconnue (délai dépassé…) : on laisse « en cours », la vérification tranchera.
      if (res.definite) {
        await reportPayout(p.id, "failed", { error: res.error });
        report.failed++;
      }
      continue;
    }
    if (res.remote.status === "succeeded") {
      await reportPayout(p.id, "succeeded", { pk: res.remote.pk, fee: res.remote.fees });
      report.sent++;
    } else if (res.remote.status === "failed") {
      await reportPayout(p.id, "failed", { pk: res.remote.pk, error: res.remote.message ?? "Refusé par l'opérateur" });
      report.failed++;
    } else {
      await reportPayout(p.id, "pending", { pk: res.remote.pk });
      report.sent++;
    }
  }
  return report;
}
