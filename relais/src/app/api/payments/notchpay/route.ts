import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/server-env";
import { verifyWebhookSignature } from "@/lib/payments/notchpay";
import { handleWebhookEvent } from "@/lib/payments/online";
import { clientKey, rateLimit } from "@/lib/rate-limit";

/**
 * Webhook Notch Pay (à déclarer dans Notch Pay › Paramètres › Webhooks) :
 *   https://<votre-domaine>/api/payments/notchpay
 *
 * Si NOTCHPAY_WEBHOOK_HASH est défini, la signature x-notch-signature est
 * exigée. Dans tous les cas, l'état du paiement est relu auprès de Notch Pay
 * avant toute confirmation : un message forgé ne peut rien valider.
 */
export async function POST(request: Request) {
  if (!rateLimit(`notchpay:${clientKey(request)}`, 120, 60_000)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  const raw = await request.text();
  if (raw.length > 100_000) return NextResponse.json({ ok: false }, { status: 413 });
  if (serverEnv.notchpayWebhookHash && !verifyWebhookSignature(raw, request.headers.get("x-notch-signature"))) {
    return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
  }
  let event: Record<string, unknown> | null = null;
  try {
    event = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }
  try {
    const handled = await handleWebhookEvent(event);
    return NextResponse.json({ ok: true, handled });
  } catch {
    // Répondre 200 évite que Notch Pay renvoie en boucle ; la page de suivi revérifie de son côté.
    return NextResponse.json({ ok: true, handled: 0 });
  }
}
