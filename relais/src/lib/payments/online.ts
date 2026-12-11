import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { env } from "@/lib/env";
import { serverEnv, onlinePaymentsEnabled } from "@/lib/server-env";
import { normalizePhone } from "@/lib/phone";
import { chargeMobileMoney, createPayment, retrievePayment, webhookReferences } from "@/lib/payments/notchpay";
import type { PaymentMethod } from "@/types/domain";

/**
 * Paiement Mobile Money en ligne (Notch Pay).
 *
 * Le serveur n'utilise pas la clé service_role : les fonctions SQL server_*
 * vérifient le secret PAYMENTS_SERVER_SECRET (dont seule l'empreinte est en
 * base). Un paiement n'est jamais confirmé sur la seule foi d'un message
 * reçu : l'état est toujours relu auprès de Notch Pay (GET /payments/{ref}).
 */
const PROVIDER = "notchpay";

function db() {
  return createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** La base reconnaît-elle le secret de ce serveur ? (voir « Connecter le paiement en ligne ») */
export async function paymentsLinked(): Promise<boolean> {
  if (!onlinePaymentsEnabled) return false;
  const { data, error } = await db().rpc("server_payments_ready", { p_secret: serverEnv.paymentsServerSecret });
  return !error && data === true;
}

type ServerPayment = {
  reference: string;
  external_reference: string | null;
  amount: number;
  status: string;
  tracking_token?: string | null;
};

export type StartResult =
  | { kind: "push_sent"; amount: number; currency: string }
  | { kind: "redirect"; url: string; amount: number; currency: string }
  | { kind: "error"; error: string };

export async function startOrderPayment(input: { token: string; method: PaymentMethod; phone: string; siteUrl: string }): Promise<StartResult> {
  if (!onlinePaymentsEnabled) return { kind: "error", error: "invalid_provider" };
  const phone = normalizePhone(input.phone);
  if (!phone) return { kind: "error", error: "invalid_phone" };
  const supabase = db();
  const secret = serverEnv.paymentsServerSecret;

  const { data, error } = await supabase.rpc("server_create_online_payment", {
    p_secret: secret,
    p_tracking_token: input.token,
    p_provider: PROVIDER,
    p_method: input.method,
    p_payer_phone: phone,
  });
  if (error || !data) return { kind: "error", error: error?.message ?? "payment_failed" };
  const p = data as { reference: string; amount: number; currency: string; order_reference: string; customer_name: string };
  const amount = Number(p.amount);

  const created = await createPayment({
    amount,
    currency: p.currency,
    reference: p.reference,
    phone,
    name: p.customer_name,
    description: `Commande ${p.order_reference}`,
    callback: `${input.siteUrl}/track/${input.token}`,
    method: input.method,
  });
  if (!created.reference && !created.authorizationUrl) return { kind: "error", error: "provider_unavailable" };

  if (created.reference) {
    await supabase.rpc("server_set_payment_external_reference", {
      p_secret: secret,
      p_reference: p.reference,
      p_external_reference: created.reference,
    });
    const charged = await chargeMobileMoney(created.reference, input.method, phone);
    if (charged.ok) return { kind: "push_sent", amount, currency: p.currency };
  }
  if (created.authorizationUrl) return { kind: "redirect", url: created.authorizationUrl, amount, currency: p.currency };
  return { kind: "error", error: "provider_unavailable" };
}

/** Relit l'état du paiement chez Notch Pay et l'enregistre s'il a abouti ou échoué. */
async function settle(payment: ServerPayment): Promise<"confirmed" | "failed" | "pending"> {
  const supabase = db();
  const secret = serverEnv.paymentsServerSecret;
  if (payment.status === "confirmed") return "confirmed";
  const lookup = payment.external_reference ?? payment.reference;
  const remote = await retrievePayment(lookup);
  if (!remote.found || remote.status === "pending") return "pending";
  const { error } = await supabase.rpc("server_confirm_online_payment", {
    p_secret: secret,
    p_any_reference: payment.reference,
    p_succeeded: remote.status === "complete",
    p_amount: remote.amount ?? undefined,
    p_provider_reference: remote.reference ?? payment.external_reference ?? undefined,
  });
  if (error) return "pending";
  return remote.status === "complete" ? "confirmed" : "failed";
}

export async function checkOrderPayment(token: string): Promise<"confirmed" | "failed" | "pending" | "none"> {
  if (!onlinePaymentsEnabled) return "none";
  const { data } = await db().rpc("server_latest_online_payment", { p_secret: serverEnv.paymentsServerSecret, p_tracking_token: token });
  if (!data) return "none";
  return settle(data as unknown as ServerPayment);
}

/** Traite un événement webhook déjà authentifié (ou non signé : l'état est de toute façon relu chez Notch Pay). */
export async function handleWebhookEvent(event: Record<string, unknown> | null): Promise<number> {
  if (!onlinePaymentsEnabled) return 0;
  const supabase = db();
  let handled = 0;
  for (const ref of webhookReferences(event)) {
    const { data } = await supabase.rpc("server_get_online_payment", { p_secret: serverEnv.paymentsServerSecret, p_any_reference: ref });
    if (!data) continue;
    await settle(data as unknown as ServerPayment);
    handled++;
    break;
  }
  return handled;
}
