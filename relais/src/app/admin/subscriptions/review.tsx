"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { endSubscriptionAction, grantSubscriptionAction, reviewSubscriptionAction } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { PLAN_META } from "@/lib/status";
import { useI18n } from "@/i18n/client";

/** Validation d'une demande : l'admin confirme avoir reçu le paiement. */
export function ReviewSubscription({ id, summary }: { id: string; summary: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [mode, setMode] = React.useState<"approve" | "reject" | null>(null);
  const [note, setNote] = React.useState("");
  const [pending, setPending] = React.useState(false);

  async function submit() {
    if (!mode) return;
    setPending(true);
    const res = await reviewSubscriptionAction(id, mode === "approve", note);
    setPending(false);
    if (!res.ok) return toast.error(t(res.error));
    toast.success(t(res.message ?? ""));
    setMode(null);
    setNote("");
    router.refresh();
  }

  return (
    <>
      <div className="flex gap-1">
        <Button size="xs" variant="success" onClick={() => setMode("approve")}>
          <Check /> {t("Activer")}
        </Button>
        <Button size="xs" variant="danger-ghost" onClick={() => setMode("reject")}>
          <X /> {t("Refuser")}
        </Button>
      </div>
      <Dialog open={mode !== null} onOpenChange={(o) => !o && setMode(null)}>
        <DialogContent
          size="sm"
          title={mode === "approve" ? t("Activer l'abonnement") : t("Refuser la demande")}
          description={summary}
          footer={
            <>
              <Button variant="ghost" onClick={() => setMode(null)}>
                {t("Annuler")}
              </Button>
              <Button variant={mode === "approve" ? "success" : "danger"} loading={pending} onClick={submit}>
                {mode === "approve" ? t("J'ai reçu le paiement, activer") : t("Refuser")}
              </Button>
            </>
          }
        >
          <Field label={mode === "approve" ? t("Note interne") : t("Motif communiqué au commerçant")} htmlFor="sub-note" optional={mode === "approve"}>
            <Textarea id="sub-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function EndSubscription({ id }: { id: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      size="xs"
      variant="ghost"
      loading={pending}
      onClick={async () => {
        const note = window.prompt(t("Motif de l'arrêt de cet abonnement :"));
        if (note === null) return;
        setPending(true);
        const res = await endSubscriptionAction(id, note);
        setPending(false);
        if (!res.ok) return toast.error(t(res.error));
        toast.success(t(res.message ?? ""));
        router.refresh();
      }}
    >
      {t("Arrêter")}
    </Button>
  );
}

/** Activation directe (paiement reçu hors application, offre commerciale). */
export function GrantSubscription({ stores, plans }: { stores: { id: string; name: string }[]; plans: string[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [storeId, setStoreId] = React.useState(stores[0]?.id ?? "");
  const [plan, setPlan] = React.useState(plans[0] ?? "");
  const [months, setMonths] = React.useState(1);
  const [note, setNote] = React.useState("");
  const [pending, setPending] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="secondary" onClick={() => setOpen(true)} disabled={!stores.length}>
        {t("Activer un plan manuellement")}
      </Button>
      <DialogContent
        size="sm"
        title={t("Activer un plan manuellement")}
        description={t("Pour un paiement reçu en dehors de l'application ou une offre. Le montant enregistré est 0.")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("Annuler")}
            </Button>
            <Button
              variant="primary"
              loading={pending}
              onClick={async () => {
                setPending(true);
                const res = await grantSubscriptionAction(storeId, plan, months, note);
                setPending(false);
                if (!res.ok) return toast.error(t(res.error));
                toast.success(t(res.message ?? ""));
                setOpen(false);
                router.refresh();
              }}
            >
              {t("Activer")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label={t("Boutique")} htmlFor="g-store">
            <NativeSelect id="g-store" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("Plan")} htmlFor="g-plan">
              <NativeSelect id="g-plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
                {plans.map((p) => (
                  <option key={p} value={p}>
                    {t(PLAN_META[p]?.name ?? p)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label={t("Durée")} htmlFor="g-months">
              <NativeSelect id="g-months" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                {[1, 3, 6, 12].map((m) => (
                  <option key={m} value={m}>
                    {m === 1 ? t("1 mois") : t("{n} mois", { n: m })}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <Field label={t("Note interne")} htmlFor="g-note" optional>
            <Textarea id="g-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
