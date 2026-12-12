"use server";

import { createHash, randomBytes } from "node:crypto";
import { after } from "next/server";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { msg } from "@/i18n/msg";
import { fail, ok, toUserMessage, type ActionResult } from "@/lib/errors";
import { checkOrderPayment, runPaymentsTick, startOrderPayment } from "@/lib/payments/online";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

const token = z.string().regex(/^[A-Za-z0-9_-]{32}$/);
const method = z.enum(["mtn_momo", "orange_money"]);
const buyerKey = z.string().regex(/^[A-Za-z0-9_-]{32,64}$/);

/**
 * Clé du client : remise au navigateur qui lance le paiement (cookie sur la
 * page de suivi + copie gardée par la page). Elle seule permet de confirmer
 * la réception ou de signaler un problème, et seulement si ce paiement a abouti.
 */
const buyerCookie = (t: string) => `mcb_${t}`;
const hashKey = (k: string) => createHash("sha256").update(k).digest("hex");

async function rememberBuyerKey(t: string, key: string) {
  (await cookies()).set(buyerCookie(t), key, {
    path: `/track/${t}`,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 120,
  });
}

/** La clé envoyée par la page si elle est valable, sinon celle du cookie. */
async function currentBuyerKey(t: string, fromPage?: string | null): Promise<string | undefined> {
  if (fromPage && buyerKey.safeParse(fromPage).success) return fromPage;
  const c = (await cookies()).get(buyerCookie(t))?.value;
  return c && buyerKey.safeParse(c).success ? c : undefined;
}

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
  input: { method: string; phone: string; key?: string | null },
): Promise<ActionResult<{ kind: "push_sent"; amount: number; currency: string; key: string }>> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  const m = method.safeParse(input.method);
  if (!m.success) return fail(msg("Choisissez Orange Money ou MTN MoMo."));
  if (!rateLimit(`pay:${t}`, 6, 10 * 60_000) || !rateLimit(`pay-ip:${await requesterKey()}`, 20, 10 * 60_000)) {
    return fail(msg("Trop de tentatives. Réessayez dans quelques minutes."));
  }
  const key = (await currentBuyerKey(t, input.key)) ?? randomBytes(24).toString("base64url");
  await rememberBuyerKey(t, key);
  const res = await startOrderPayment({ token: t, method: m.data, phone: input.phone, buyerKeyHash: hashKey(key) });
  if (res.kind === "error") return fail(PROVIDER_ERRORS[res.error] ?? toUserMessage({ message: res.error }));
  return ok({ kind: "push_sent", amount: res.amount, currency: res.currency, key });
}

/**
 * Ce navigateur est-il celui du client qui a payé ? Accepte la clé gardée par
 * la page (ou reçue par son lien personnel) et la remet alors dans le cookie.
 */
export async function checkBuyerAction(t: string, key?: string | null): Promise<ActionResult<{ buyer: boolean }>> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  if (!rateLimit(`buyer:${t}`, 30, 10 * 60_000) || !rateLimit(`buyer-ip:${await requesterKey()}`, 60, 10 * 60_000)) {
    return ok({ buyer: false });
  }
  const k = await currentBuyerKey(t, key);
  if (!k) return ok({ buyer: false });
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("order_buyer_status", { p_token: t, p_key: k });
  if (data === true && key && key === k) await rememberBuyerKey(t, k);
  return ok({ buyer: data === true });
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
export async function confirmReceivedAction(t: string, key?: string | null): Promise<ActionResult> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  if (!rateLimit(`received:${t}`, 5, 10 * 60_000)) return fail(msg("Trop de tentatives. Réessayez dans quelques minutes."));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("confirm_order_received", { p_token: t, p_key: await currentBuyerKey(t, key) });
  if (error) return fail(toUserMessage(error));
  processSoon();
  return ok(null, msg("Merci ! Le paiement est versé à la boutique."));
}

/** Le client signale un problème dans le délai : l'argent reste bloqué. */
export async function requestRefundAction(t: string, reason: string, key?: string | null): Promise<ActionResult> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  if (!rateLimit(`refund:${t}`, 5, 10 * 60_000)) return fail(msg("Trop de tentatives. Réessayez dans quelques minutes."));
  const text = (reason ?? "").trim();
  if (text.length < 5) return fail(msg("Expliquez le problème en quelques mots."));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("request_order_refund", {
    p_token: t,
    p_reason: text.slice(0, 1000),
    p_key: await currentBuyerKey(t, key),
  });
  if (error) return fail(toUserMessage(error));
  return ok(null, msg("Demande envoyée. Votre argent reste bloqué le temps que la boutique réponde."));
}
