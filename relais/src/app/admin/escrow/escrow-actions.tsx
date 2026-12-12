"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cancelWithdrawalAction, resolveEscrowAction, retryPayoutAction } from "@/lib/actions/escrow";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { useI18n } from "@/i18n/client";

/** Décision de l'administrateur sur un litige. */
export function ResolveEscrow({ escrowId }: { escrowId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [note, setNote] = React.useState("");
  const [pending, setPending] = React.useState<"refund" | "release" | null>(null);

  async function decide(decision: "refund" | "release") {
    const question =
      decision === "refund"
        ? t("Rembourser le client ? L'argent lui sera renvoyé sur le numéro qui a payé, et la commande sera annulée si elle n'était pas livrée.")
        : t("Payer le vendeur ? L'argent s'ajoutera à son solde et le client ne pourra plus être remboursé par la plateforme.");
    if (!window.confirm(question)) return;
    setPending(decision);
    const res = await resolveEscrowAction(escrowId, decision, note);
    setPending(null);
    if (!res.ok) return toast.error(t(res.error));
    toast.success(t(res.message ?? ""));
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <Field label={t("Motif de la décision")} htmlFor={`decision-${escrowId}`} hint={t("Visible dans l'historique de la commande.")}>
        <Textarea id={`decision-${escrowId}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" loading={pending === "refund"} disabled={note.trim().length < 3} onClick={() => void decide("refund")}>
          {t("Rembourser le client")}
        </Button>
        <Button size="sm" variant="secondary" loading={pending === "release"} disabled={note.trim().length < 3} onClick={() => void decide("release")}>
          {t("Payer le vendeur")}
        </Button>
      </div>
    </div>
  );
}

export function RetryPayout({ payoutId }: { payoutId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      size="xs"
      variant="secondary"
      loading={pending}
      onClick={async () => {
        setPending(true);
        const res = await retryPayoutAction(payoutId);
        setPending(false);
        if (!res.ok) return toast.error(t(res.error));
        toast.success(t(res.message ?? ""));
        router.refresh();
      }}
    >
      {t("Relancer")}
    </Button>
  );
}

/** Annule un retrait bloqué : le montant revient sur le solde du vendeur. */
export function CancelWithdrawal({ payoutId }: { payoutId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      size="xs"
      variant="ghost"
      loading={pending}
      onClick={async () => {
        const note = window.prompt(t("Pourquoi annuler ce retrait ? (le vendeur pourra en refaire un)"));
        if (note === null) return;
        setPending(true);
        const res = await cancelWithdrawalAction(payoutId, note);
        setPending(false);
        if (!res.ok) return toast.error(t(res.error));
        toast.success(t(res.message ?? ""));
        router.refresh();
      }}
    >
      {t("Annuler le retrait")}
    </Button>
  );
}
