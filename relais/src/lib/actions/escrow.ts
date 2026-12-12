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
  return ok(null, accept ? msg("Remboursement accepté : le client est remboursé automatiquement.") : msg("Refus envoyé : l'administration va trancher."));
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
  return ok(null, decision === "refund" ? msg("Le client va être remboursé.") : msg("Le vendeur va être payé."));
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
