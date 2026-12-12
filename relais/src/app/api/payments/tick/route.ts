import { NextResponse } from "next/server";
import { runPaymentsTick } from "@/lib/payments/online";
import { clientKey, rateLimit } from "@/lib/rate-limit";

/**
 * Passage de traitement des paiements en ligne : versements aux vendeurs,
 * remboursements, paiements restés en attente.
 *
 * Appelé par la base (pg_cron + pg_net) toutes les deux minutes quand il y a
 * du travail. L'appel ne demande aucun secret : il ne fait qu'exécuter ce que
 * la base a déjà décidé, et la base n'autorise qu'un passage toutes les 20 s.
 */
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!rateLimit(`tick:${clientKey(request)}`, 10, 60_000)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  try {
    const report = await runPaymentsTick();
    return NextResponse.json({ ok: true, ...report });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
