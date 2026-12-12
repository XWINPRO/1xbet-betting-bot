"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { msg } from "@/i18n/msg";
import { checkSubscriptionPayment, startSubscriptionPayment } from "@/lib/payments/online";
import { rateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStoreContext } from "@/lib/auth";
import { subscriptionRequestSchema } from "@/lib/validation/schemas";
import { fail, ok, toUserMessage, zodFieldErrors, type ActionResult } from "@/lib/errors";

/**
 * Le commerçant déclare avoir payé un plan par mobile money. Aucun débit
 * n'est simulé : l'administrateur vérifie la transaction reçue puis active
 * l'abonnement.
 */
export async function requestSubscriptionAction(input: unknown): Promise<ActionResult<{ reference: string }>> {
  const ctx = await getStoreContext();
  if (!ctx.isOwner) return fail(msg("Action réservée au propriétaire."));
  const parsed = subscriptionRequestSchema.safeParse(input);
  if (!parsed.success) return fail(msg("Vérifiez les champs."), zodFieldErrors(parsed.error.issues));
  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("request_subscription", {
    p_store_id: ctx.storeId,
    p_plan_code: d.plan_code,
    p_months: d.months,
    p_method: d.method,
    p_payer_phone: d.payer_phone,
    p_payment_reference: d.payment_reference,
    p_note: d.note ?? undefined,
  });
  if (error || !data) return fail(toUserMessage(error));
  revalidatePath("/dashboard", "layout");
  return ok({ reference: data }, msg("Demande envoyée. Votre plan sera activé dès la vérification du paiement."));
}

export async function cancelSubscriptionRequestAction(id: string): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_subscription_request", { p_subscription_id: id });
  if (error) return fail(toUserMessage(error));
  revalidatePath("/dashboard", "layout");
  return ok(null, msg("Demande annulée."));
}

const onlineSubscriptionSchema = z.object({
  plan_code: z.enum(["starter", "pro", "business"], { error: msg("Choisissez un plan") }),
  months: z.coerce.number().refine((v) => [1, 3, 6, 12].includes(v), msg("Durée invalide")),
  method: z.enum(["orange_money", "mtn_momo"], { error: msg("Choisissez le moyen de paiement") }),
  payer_phone: z
    .string()
    .trim()
    .refine((v) => /^6\d{8}$/.test(v.replace(/\D/g, "").replace(/^237(?=6\d{8}$)/, "")), msg("Numéro camerounais à 9 chiffres (6XX XX XX XX).")),
});

const SUBSCRIPTION_PAYMENT_ERRORS: Record<string, string> = {
  provider_unavailable: msg("Le service de paiement ne répond pas. Réessayez dans un instant."),
  payer_insufficient_balance: msg("Solde insuffisant sur ce numéro. Rechargez-le ou utilisez un autre numéro."),
  provider_limit_reached: msg("Le plafond de paiement est atteint pour le moment. Réessayez plus tard."),
  payment_failed: msg("Le paiement n'a pas abouti. Vous pouvez réessayer."),
};

/** Paiement d'un abonnement en ligne : demande de validation envoyée sur le téléphone. */
export async function startSubscriptionPaymentAction(input: unknown): Promise<ActionResult<{ reference: string; amount: number; currency: string }>> {
  const ctx = await getStoreContext();
  if (!ctx.isOwner) return fail(msg("Action réservée au propriétaire."));
  const parsed = onlineSubscriptionSchema.safeParse(input);
  if (!parsed.success) return fail(msg("Vérifiez les champs."), zodFieldErrors(parsed.error.issues));
  if (!rateLimit(`sub-pay:${ctx.storeId}`, 6, 10 * 60_000)) return fail(msg("Trop de tentatives. Réessayez dans quelques minutes."));
  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  const res = await startSubscriptionPayment({
    method: d.method,
    phone: d.payer_phone,
    createRequest: async (payer) => {
      const { data, error } = await supabase.rpc("start_subscription_payment", {
        p_store_id: ctx.storeId,
        p_plan_code: d.plan_code,
        p_months: d.months,
        p_method: d.method,
        p_payer_phone: payer,
      });
      if (error || !data) return { error: toUserMessage(error) };
      const r = data as { reference: string; amount: number; currency: string };
      return { reference: r.reference, amount: Number(r.amount), currency: r.currency };
    },
  });
  if (res.kind === "error") return fail(SUBSCRIPTION_PAYMENT_ERRORS[res.error] ?? toUserMessage({ message: res.error }));
  revalidatePath("/dashboard/billing");
  return ok({ reference: res.reference ?? "", amount: res.amount, currency: res.currency });
}

/** Le propriétaire attend la validation de son paiement d'abonnement. */
export async function checkSubscriptionPaymentAction(reference: string): Promise<ActionResult<{ state: "confirmed" | "failed" | "pending" | "none" }>> {
  const ctx = await getStoreContext();
  if (!ctx.isOwner || !/^ABO-[A-Z0-9]{4,12}$/i.test(reference)) return fail(msg("Demande introuvable."));
  if (!rateLimit(`sub-check:${reference}`, 60, 10 * 60_000)) return ok({ state: "pending" });
  // La demande doit appartenir à cette boutique (lecture avec la session du propriétaire).
  const supabase = await createSupabaseServerClient();
  const { data: own } = await supabase.from("store_subscriptions").select("id").eq("store_id", ctx.storeId).eq("reference", reference).maybeSingle();
  if (!own) return fail(msg("Demande introuvable."));
  try {
    const state = await checkSubscriptionPayment(reference);
    if (state === "confirmed") revalidatePath("/dashboard", "layout");
    return ok({ state });
  } catch {
    return ok({ state: "pending" });
  }
}
