"use client";

import * as React from "react";
import { toast } from "sonner";
import { CircleCheck, Link2, ShieldCheck, TriangleAlert } from "lucide-react";
import { checkBuyerAction, confirmReceivedAction, requestRefundAction } from "@/lib/actions/payments";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/page";
import { env } from "@/lib/env";
import { useI18n } from "@/i18n/client";
import type { OrderStatus, OrderTrackingPayload } from "@/types/domain";

const KEY_PREFIX = "mcb:";
const KEY_RE = /^[A-Za-z0-9_-]{32,64}$/;

/** Clé du client gardée par ce navigateur (copie de celle du cookie de paiement). */
export function readBuyerKey(token: string): string | null {
  try {
    const k = localStorage.getItem(KEY_PREFIX + token);
    return k && KEY_RE.test(k) ? k : null;
  } catch {
    return null;
  }
}

export function saveBuyerKey(token: string, key: string) {
  try {
    if (KEY_RE.test(key)) localStorage.setItem(KEY_PREFIX + token, key);
  } catch {
    // Navigation privée : le cookie posé au paiement suffit.
  }
}

/**
 * Paiement protégé, côté client : l'argent payé en ligne reste conservé par la
 * plateforme jusqu'à la confirmation de réception (ou la fin du délai).
 * « J'ai bien reçu » et « Signaler un problème » ne sont proposés qu'au
 * navigateur qui a payé, jamais à la boutique ni au livreur.
 */
export function EscrowPanel({
  token,
  status,
  escrow,
  currency,
  initialIsBuyer,
  onChanged,
}: {
  token: string;
  status: OrderStatus;
  escrow: NonNullable<OrderTrackingPayload["escrow"]>;
  currency: string;
  initialIsBuyer: boolean;
  onChanged: () => void;
}) {
  const { t, f } = useI18n();
  const [busy, setBusy] = React.useState<"confirm" | "refund" | null>(null);
  const [reporting, setReporting] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isBuyer, setIsBuyer] = React.useState(initialIsBuyer);
  const [localKey, setLocalKey] = React.useState<string | null>(null);
  const amount = f.money(escrow.amount, currency);
  const app = env.appName;

  // Lien personnel (#k=…) ouvert sur un autre téléphone, ou clé gardée lors du paiement.
  React.useEffect(() => {
    const m = window.location.hash.match(/^#k=([A-Za-z0-9_-]{32,64})$/);
    if (m) {
      saveBuyerKey(token, m[1]);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setLocalKey(m ? m[1] : readBuyerKey(token));
  }, [token]);

  // Le paiement vient d'aboutir, ou la clé n'est que dans ce navigateur : on vérifie auprès du serveur.
  React.useEffect(() => {
    if (isBuyer) return;
    let cancelled = false;
    void checkBuyerAction(token, localKey).then((res) => {
      if (!cancelled && res.ok && res.data.buyer) setIsBuyer(true);
    });
    return () => {
      cancelled = true;
    };
  }, [token, localKey, isBuyer, escrow.status]);

  async function copyPersonalLink() {
    if (!localKey) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/track/${token}#k=${localKey}`);
      toast.success(t("Lien copié. Ne le donnez à personne : il permet de confirmer la réception à votre place."));
    } catch {
      toast.error(t("Impossible de copier le lien sur ce navigateur."));
    }
  }

  async function confirm() {
    if (!window.confirm(t("Confirmez-vous avoir bien reçu votre commande, conforme à ce que vous avez payé ? La boutique sera payée et vous ne pourrez plus demander de remboursement."))) return;
    setBusy("confirm");
    setError(null);
    const res = await confirmReceivedAction(token, localKey);
    setBusy(null);
    if (!res.ok) return setError(res.error);
    toast.success(t(res.message ?? ""));
    onChanged();
  }

  async function requestRefund() {
    setBusy("refund");
    setError(null);
    const res = await requestRefundAction(token, reason, localKey);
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
      if (status === "delivery_failed") {
        tone = "warning";
        icon = <TriangleAlert />;
        title = t("Livraison non effectuée");
        body = t("Vos {amount} restent conservés par {app}. Si vous avez finalement reçu la commande, confirmez-le ; sinon, vous pouvez demander un remboursement.", { amount, app });
      } else if (status !== "delivered") {
        body = escrow.can_confirm
          ? t("Vos {amount} sont conservés par {app}. Dès que vous avez la commande en main, confirmez la réception : la boutique sera payée.", { amount, app })
          : t("Vos {amount} sont conservés par {app}. La boutique ne sera payée qu'après la livraison, quand vous aurez confirmé la réception.", { amount, app });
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
      {(escrow.can_confirm || escrow.can_request_refund) && !isBuyer ? (
        <p className="text-sm text-ink-3">
          {t("Les boutons « J'ai bien reçu » et « Signaler un problème » n'apparaissent que sur le téléphone qui a payé la commande, sans être connecté au compte de la boutique ou d'un livreur.")}
        </p>
      ) : null}
      {(escrow.can_confirm || escrow.can_request_refund) && isBuyer ? (
        reporting ? (
          <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
            <Field
              label={t("Quel est le problème ?")}
              htmlFor="refund-reason"
              hint={
                status === "delivered"
                  ? t("Article manquant, abîmé, différent de la commande… Soyez précis : la boutique et l'administration liront votre message.")
                  : t("Commande qui n'arrive pas, que vous ne voulez plus… Soyez précis : la boutique et l'administration liront votre message. Si le remboursement est accordé, la commande est annulée.")
              }
            >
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
            {localKey ? (
              <Button variant="ghost" onClick={() => void copyPersonalLink()}>
                <Link2 />
                {t("Copier mon lien personnel")}
              </Button>
            ) : null}
          </div>
        )
      ) : null}
    </section>
  );
}
