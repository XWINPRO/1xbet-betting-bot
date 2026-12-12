"use client";

import * as React from "react";
import { toast } from "sonner";
import { CircleCheck, ShieldCheck, TriangleAlert } from "lucide-react";
import { confirmReceivedAction, requestRefundAction } from "@/lib/actions/payments";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/page";
import { env } from "@/lib/env";
import { useI18n } from "@/i18n/client";
import type { OrderStatus, OrderTrackingPayload } from "@/types/domain";

/**
 * Paiement protégé, côté client : l'argent payé en ligne reste conservé par la
 * plateforme jusqu'à la confirmation de réception (ou la fin du délai).
 */
export function EscrowPanel({
  token,
  status,
  escrow,
  currency,
  onChanged,
}: {
  token: string;
  status: OrderStatus;
  escrow: NonNullable<OrderTrackingPayload["escrow"]>;
  currency: string;
  onChanged: () => void;
}) {
  const { t, f } = useI18n();
  const [busy, setBusy] = React.useState<"confirm" | "refund" | null>(null);
  const [reporting, setReporting] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const amount = f.money(escrow.amount, currency);
  const app = env.appName;

  async function confirm() {
    if (!window.confirm(t("Confirmez-vous avoir bien reçu votre commande, conforme à ce que vous avez payé ? La boutique sera payée et vous ne pourrez plus demander de remboursement."))) return;
    setBusy("confirm");
    setError(null);
    const res = await confirmReceivedAction(token);
    setBusy(null);
    if (!res.ok) return setError(res.error);
    toast.success(t(res.message ?? ""));
    onChanged();
  }

  async function requestRefund() {
    setBusy("refund");
    setError(null);
    const res = await requestRefundAction(token, reason);
    setBusy(null);
    if (!res.ok) return setError(res.error);
    toast.success(t(res.message ?? ""));
    setReporting(false);
    onChanged();
  }

  if (status === "cancelled" && escrow.status !== "refunding" && escrow.status !== "refunded") return null;

  let tone: "accent" | "success" | "warning" | "neutral" = "accent";
  let icon = <ShieldCheck />;
  let title = t("Paiement protégé");
  let body: string;

  switch (escrow.status) {
    case "held":
      if (status !== "delivered") {
        body = t("Vos {amount} sont conservés par {app}. La boutique ne sera payée qu'après la livraison, quand vous aurez confirmé la réception.", { amount, app });
      } else {
        title = t("Avez-vous bien reçu votre commande ?");
        body = escrow.release_after
          ? t("Votre paiement reste protégé jusqu'au {date}. Confirmez la réception pour que la boutique soit payée, ou signalez un problème avant cette date. Sans réponse, la boutique sera payée automatiquement.", {
              date: f.dateTime(escrow.release_after),
            })
          : t("Confirmez la réception pour que la boutique soit payée, ou signalez un problème.");
      }
      break;
    case "refund_requested":
      tone = "warning";
      icon = <TriangleAlert />;
      title = t("Demande de remboursement envoyée");
      body = t("La boutique doit accepter ou refuser votre demande. Si elle refuse ou ne répond pas, l'équipe de {app} tranchera. Votre argent reste bloqué en attendant.", { app });
      break;
    case "disputed":
      tone = "warning";
      icon = <TriangleAlert />;
      title = t("Demande en cours d'examen");
      body = t("La boutique n'a pas accepté le remboursement. L'équipe de {app} examine votre demande ; votre argent reste bloqué jusqu'à sa décision.", { app });
      break;
    case "releasing":
    case "released":
      tone = "success";
      icon = <CircleCheck />;
      title = escrow.buyer_confirmed_at ? t("Réception confirmée") : t("Paiement versé à la boutique");
      body = escrow.buyer_confirmed_at ? t("Merci ! La boutique a été payée.") : t("Le délai de réclamation est passé : la boutique a été payée.");
      break;
    case "refunding":
      tone = "neutral";
      title = t("Remboursement en cours");
      body = t("Vos {amount} vous sont renvoyés sur le numéro qui a payé. Cela peut prendre quelques minutes.", { amount });
      break;
    case "refunded":
      tone = "success";
      icon = <CircleCheck />;
      title = t("Vous avez été remboursé(e)");
      body = t("{amount} ont été renvoyés sur le numéro qui a payé.", { amount });
      break;
  }

  return (
    <section className="flex flex-col gap-3">
      <Notice tone={tone} icon={icon} title={title}>
        {body}
      </Notice>
      {error ? <Notice tone="danger">{t(error)}</Notice> : null}
      {escrow.can_confirm || escrow.can_request_refund ? (
        reporting ? (
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
            <Field label={t("Quel est le problème ?")} htmlFor="refund-reason" hint={t("Article manquant, abîmé, différent de la commande… Soyez précis : la boutique et l'administration liront votre message.")}>
              <Textarea id="refund-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" loading={busy === "refund"} disabled={reason.trim().length < 5} onClick={() => void requestRefund()}>
                {t("Demander un remboursement")}
              </Button>
              <Button variant="ghost" onClick={() => setReporting(false)}>
                {t("Annuler")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {escrow.can_confirm ? (
              <Button variant="primary" loading={busy === "confirm"} onClick={() => void confirm()}>
                {escrow.status === "held" ? t("Oui, j'ai bien reçu ma commande") : t("Finalement, j'ai bien reçu ma commande")}
              </Button>
            ) : null}
            {escrow.can_request_refund ? (
              <Button variant="secondary" onClick={() => setReporting(true)}>
                {t("Signaler un problème")}
              </Button>
            ) : null}
          </div>
        )
      ) : null}
    </section>
  );
}
