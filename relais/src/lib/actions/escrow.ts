"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { msg } from "@/i18n/msg";
import { getStoreContext, requireAdmin } from "@/lib/auth";
import { fail, ok, toUserMessage, zodFieldErrors, type ActionResult } from "@/lib/errors";
import { runPaymentsTick } from "@/lib/payments/online";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Lance l'envoi des versements juste après la réponse. */
function processSoon() {
  after(async () => {
    try {
      await runPaymentsTick();
    } catch {
      // La base relancera le traitement dans les deux minutes.
    }
  });
}

const uuid = z.uuid();

const payoutAccountSchema = z.object({
  service: z.enum(["MTN", "ORANGE"], { error: msg("Choisissez MTN ou Orange.") }),
  phone: z
    .string()
    .trim()
    .refine((v) => /^6\d{8}$/.test(v.replace(/\D/g, "").replace(/^237(?=6\d{8}$)/, "")), msg("Numéro camerounais à 9 chiffres (6XX XX XX XX).")),
  holder_name: z.string().trim().min(2, msg("Indiquez le nom du titulaire du compte.")).max(80),
});

/** Le propriétaire enregistre le numéro Mobile Money qui reçoit ses ventes en ligne. */
export async function setPayoutAccountAction(input: unknown): Promise<ActionResult> {
  const ctx = await getStoreContext();
  if (!ctx.isOwner) return fail(msg("Action réservée au propriétaire."));
  const parsed = payoutAccountSchema.safeParse(input);
  if (!parsed.success) return fail(msg("Vérifiez les champs."), zodFieldErrors(parsed.error.issues));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_store_payout_account", {
    p_store_id: ctx.storeId,
    p_service: parsed.data.service,
    p_phone: parsed.data.phone,
    p_holder_name: parsed.data.holder_name,
  });
  if (error) return fail(toUserMessage(error));
  processSoon();
  revalidatePath("/dashboard/payouts");
  return ok(null, msg("Numéro de versement enregistré."));
}

/** Le propriétaire retire tout ou partie de son solde vers son numéro Mobile Money. */
export async function requestWithdrawalAction(amount: number): Promise<ActionResult<{ reference: string; amount: number }>> {
  const ctx = await getStoreContext();
  if (!ctx.isOwner) return fail(msg("Action réservée au propriétaire."));
  const value = Math.floor(Number(amount));
  if (!Number.isFinite(value) || value <= 0) return fail(msg("Indiquez un montant."));
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("request_vendor_withdrawal", { p_store_id: ctx.storeId, p_amount: value });
  if (error || !data) return fail(toUserMessage(error ?? { message: "unknown" }));
  processSoon();
  revalidatePath("/dashboard/payouts");
  const res = data as { reference: string; amount: number };
  return ok({ reference: res.reference, amount: Number(res.amount) }, msg("Retrait demandé : l'argent arrive sur votre numéro dans quelques minutes."));
}

/** L'administrateur annule un retrait bloqué : l'argent revient sur le solde du vendeur. */
export async function cancelWithdrawalAction(payoutId: string, note: string): Promise<ActionResult> {
  await requireAdmin();
  if (!uuid.safeParse(payoutId).success) return fail(msg("Versement introuvable."));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_cancel_withdrawal", { p_payout_id: payoutId, p_note: (note ?? "").trim().slice(0, 500) });
  if (error) return fail(toUserMessage(error));
  revalidatePath("/admin/escrow");
  return ok(null, msg("Retrait annulé : le montant est revenu sur le solde du vendeur."));
}

/** Le vendeur accepte ou refuse une demande de remboursement. */
export async function respondRefundAction(orderId: string, accept: boolean, note: string): Promise<ActionResult> {
  if (!uuid.safeParse(orderId).success) return fail(msg("Commande introuvable."));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("vendor_respond_refund", {
    p_order_id: orderId,
    p_accept: accept,
    p_note: (note ?? "").trim().slice(0, 1000) || undefined,
  });
  if (error) return fail(toUserMessage(error));
  if (accept) processSoon();
  revalidatePath("/dashboard/payouts");
  revalidatePath(`/dashboard/orders/${orderId}`);
  return ok(
    null,
    accept
      ? msg("Remboursement accepté : le client est remboursé automatiquement (et la commande est annulée si elle n'était pas encore livrée).")
      : msg("Refus envoyé : l'administration va trancher."),
  );
}

/** L'administrateur tranche un litige : rembourser le client ou payer le vendeur. */
export async function resolveEscrowAction(escrowId: string, decision: "refund" | "release", note: string): Promise<ActionResult> {
  await requireAdmin();
  if (!uuid.safeParse(escrowId).success || !["refund", "release"].includes(decision)) return fail(msg("Demande invalide."));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_resolve_escrow", {
    p_escrow_id: escrowId,
    p_decision: decision,
    p_note: (note ?? "").trim().slice(0, 1000),
  });
  if (error) return fail(toUserMessage(error));
  processSoon();
  revalidatePath("/admin/escrow");
  return ok(null, decision === "refund" ? msg("Le client va être remboursé.") : msg("Le montant est ajouté au solde du vendeur."));
}

/** L'administrateur relance un versement en échec. */
export async function retryPayoutAction(payoutId: string): Promise<ActionResult> {
  await requireAdmin();
  if (!uuid.safeParse(payoutId).success) return fail(msg("Versement introuvable."));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_retry_payout", { p_payout_id: payoutId });
  if (error) return fail(toUserMessage(error));
  processSoon();
  revalidatePath("/admin/escrow");
  return ok(null, msg("Versement relancé."));
}
