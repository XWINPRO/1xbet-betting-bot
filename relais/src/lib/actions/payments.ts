"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { msg } from "@/i18n/msg";
import { fail, ok, toUserMessage, type ActionResult } from "@/lib/errors";
import { checkOrderPayment, runPaymentsTick, startOrderPayment } from "@/lib/payments/online";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

const token = z.string().regex(/^[A-Za-z0-9_-]{32}$/);
const method = z.enum(["mtn_momo", "orange_money"]);

async function requesterKey() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

/** Lance l'envoi des versements juste après la réponse (sans faire attendre l'utilisateur). */
function processSoon() {
  after(async () => {
    try {
      await runPaymentsTick();
    } catch {
      // La base relancera le traitement dans les deux minutes.
    }
  });
}

const PROVIDER_ERRORS: Record<string, string> = {
  provider_unavailable: msg("Le service de paiement ne répond pas. Réessayez dans un instant."),
  payer_insufficient_balance: msg("Solde insuffisant sur ce numéro. Rechargez-le ou utilisez un autre numéro."),
  provider_limit_reached: msg("Le plafond de paiement est atteint pour le moment. Réessayez plus tard ou payez à la livraison."),
  payment_failed: msg("Le paiement n'a pas abouti. Vous pouvez réessayer."),
};

export async function payOrderAction(
  t: string,
  input: { method: string; phone: string },
): Promise<ActionResult<{ kind: "push_sent"; amount: number; currency: string }>> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  const m = method.safeParse(input.method);
  if (!m.success) return fail(msg("Choisissez Orange Money ou MTN MoMo."));
  if (!rateLimit(`pay:${t}`, 6, 10 * 60_000) || !rateLimit(`pay-ip:${await requesterKey()}`, 20, 10 * 60_000)) {
    return fail(msg("Trop de tentatives. Réessayez dans quelques minutes."));
  }
  const res = await startOrderPayment({ token: t, method: m.data, phone: input.phone });
  if (res.kind === "error") return fail(PROVIDER_ERRORS[res.error] ?? toUserMessage({ message: res.error }));
  return ok({ kind: "push_sent", amount: res.amount, currency: res.currency });
}

export async function checkPaymentAction(t: string): Promise<ActionResult<{ state: "confirmed" | "failed" | "pending" | "none" }>> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  if (!rateLimit(`check:${t}`, 40, 10 * 60_000)) return ok({ state: "pending" });
  try {
    return ok({ state: await checkOrderPayment(t) });
  } catch {
    return ok({ state: "pending" });
  }
}

/** Le client confirme avoir bien reçu sa commande : le vendeur est payé. */
export async function confirmReceivedAction(t: string): Promise<ActionResult> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  if (!rateLimit(`received:${t}`, 5, 10 * 60_000)) return fail(msg("Trop de tentatives. Réessayez dans quelques minutes."));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("confirm_order_received", { p_token: t });
  if (error) return fail(toUserMessage(error));
  processSoon();
  return ok(null, msg("Merci ! La boutique va recevoir son paiement."));
}

/** Le client signale un problème dans le délai : l'argent reste bloqué. */
export async function requestRefundAction(t: string, reason: string): Promise<ActionResult> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  if (!rateLimit(`refund:${t}`, 5, 10 * 60_000)) return fail(msg("Trop de tentatives. Réessayez dans quelques minutes."));
  const text = (reason ?? "").trim();
  if (text.length < 5) return fail(msg("Expliquez le problème en quelques mots."));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("request_order_refund", { p_token: t, p_reason: text.slice(0, 1000) });
  if (error) return fail(toUserMessage(error));
  return ok(null, msg("Demande envoyée. Votre argent reste bloqué le temps que la boutique réponde."));
}
