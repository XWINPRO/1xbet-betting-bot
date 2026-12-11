"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { msg } from "@/i18n/msg";
import { getSiteUrl } from "@/lib/auth";
import { fail, ok, toUserMessage, type ActionResult } from "@/lib/errors";
import { checkOrderPayment, startOrderPayment } from "@/lib/payments/online";
import { rateLimit } from "@/lib/rate-limit";

const token = z.string().regex(/^[A-Za-z0-9_-]{32}$/);
const method = z.enum(["mtn_momo", "orange_money"]);

async function requesterKey() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

export async function payOrderAction(
  t: string,
  input: { method: string; phone: string },
): Promise<ActionResult<{ kind: "push_sent" | "redirect"; url?: string; amount: number; currency: string }>> {
  if (!token.safeParse(t).success) return fail(msg("Lien invalide."));
  const m = method.safeParse(input.method);
  if (!m.success) return fail(msg("Choisissez Orange Money ou MTN MoMo."));
  if (!rateLimit(`pay:${t}`, 6, 10 * 60_000) || !rateLimit(`pay-ip:${await requesterKey()}`, 20, 10 * 60_000)) {
    return fail(msg("Trop de tentatives. Réessayez dans quelques minutes."));
  }
  const res = await startOrderPayment({ token: t, method: m.data, phone: input.phone, siteUrl: await getSiteUrl() });
  if (res.kind === "error") {
    if (res.error === "provider_unavailable") return fail(msg("Le service de paiement ne répond pas. Réessayez dans un instant."));
    return fail(toUserMessage({ message: res.error }));
  }
  return ok(res.kind === "redirect" ? { kind: "redirect", url: res.url, amount: res.amount, currency: res.currency } : { kind: "push_sent", amount: res.amount, currency: res.currency });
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
