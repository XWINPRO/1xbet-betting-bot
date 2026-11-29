"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cancelSubscriptionRequestAction, requestSubscriptionAction } from "@/lib/actions/billing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/page";
import { PLAN_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";
import type { PaymentDetails } from "@/types/domain";

type PaidPlan = { code: string; price_monthly: number; currency: string };

const MONTHS = [1, 3, 6, 12] as const;

/**
 * Le commerçant paie par mobile money au numéro de la plateforme, puis
 * déclare la référence de la transaction. L'administrateur vérifie le
 * paiement reçu et active le plan : aucun débit n'est simulé ici.
 */
export function SubscribeButton({
  plan,
  payment,
  disabled,
  label,
  variant = "primary",
}: {
  plan: PaidPlan;
  payment: PaymentDetails;
  disabled?: boolean;
  label: string;
  variant?: "primary" | "secondary";
}) {
  const { t, f } = useI18n();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [months, setMonths] = React.useState<number>(1);
  const [method, setMethod] = React.useState<"orange_money" | "mtn_momo">(payment.orange_money ? "orange_money" : "mtn_momo");
  const [payerPhone, setPayerPhone] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [note, setNote] = React.useState("");

  const total = plan.price_monthly * months;
  const number = method === "orange_money" ? payment.orange_money : payment.mtn_momo;
  const name = t(PLAN_META[plan.code]?.name ?? plan.code);

  async function submit() {
    setPending(true);
    setError(null);
    const res = await requestSubscriptionAction({
      plan_code: plan.code,
      months,
      method,
      payer_phone: payerPhone,
      payment_reference: reference,
      note,
    });
    setPending(false);
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {});
      setError(res.error);
      return;
    }
    toast.success(t(res.message ?? ""));
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant={variant} className="w-full" disabled={disabled} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <DialogContent
        size="md"
        title={t("Passer au plan {plan}", { plan: name })}
        description={t("Payez par mobile money, puis indiquez la référence de la transaction. Le plan est activé dès que le paiement est vérifié.")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("Annuler")}
            </Button>
            <Button variant="primary" loading={pending} disabled={!number} onClick={submit}>
              {t("Envoyer la demande")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {error ? <Notice tone="danger">{t(error)}</Notice> : null}
          <Field label={t("Durée")} htmlFor="sub-months" error={errors.months}>
            <div id="sub-months" className="grid grid-cols-4 gap-2">
              {MONTHS.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={months === m}
                  onClick={() => setMonths(m)}
                  className={cn(
                    "rounded-md border px-2 py-2 text-[13px] font-medium",
                    months === m ? "border-ink bg-ink text-white" : "border-line-strong text-ink-2 hover:bg-subtle",
                  )}
                >
                  {m === 1 ? t("1 mois") : t("{n} mois", { n: m })}
                </button>
              ))}
            </div>
          </Field>

          <div className="rounded-md border border-line bg-subtle px-4 py-3 text-[13.5px]">
            <p className="text-ink-3">{t("Montant à payer")}</p>
            <p className="text-xl font-semibold tabular">{f.money(total, plan.currency)}</p>
          </div>

          <Field label={t("Moyen de paiement")} htmlFor="sub-method" error={errors.method}>
            <NativeSelect id="sub-method" value={method} onChange={(e) => setMethod(e.target.value as "orange_money" | "mtn_momo")}>
              <option value="orange_money" disabled={!payment.orange_money}>
                Orange Money
              </option>
              <option value="mtn_momo" disabled={!payment.mtn_momo}>
                MTN Mobile Money
              </option>
            </NativeSelect>
          </Field>

          {number ? (
            <Notice tone="accent" title={t("Envoyez {amount} au {number}", { amount: f.money(total, plan.currency), number })}>
              {payment.payee_name ? t("Bénéficiaire : {name}.", { name: payment.payee_name }) : null}{" "}
              {t("Conservez le SMS de confirmation : il contient la référence de la transaction.")}
            </Notice>
          ) : (
            <Notice tone="warning">{t("Ce moyen de paiement n'est pas encore configuré par l'administration.")}</Notice>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Numéro qui a payé")} htmlFor="sub-phone" error={errors.payer_phone}>
              <Input id="sub-phone" type="tel" inputMode="tel" value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} />
            </Field>
            <Field label={t("Référence de la transaction")} htmlFor="sub-ref" error={errors.payment_reference} hint={t("Indiquée dans le SMS de confirmation.")}>
              <Input id="sub-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
            </Field>
          </div>
          <Field label={t("Message pour l'administration")} htmlFor="sub-note" optional>
            <Textarea id="sub-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CancelRequestButton({ id }: { id: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      size="xs"
      variant="ghost"
      loading={pending}
      onClick={async () => {
        if (!window.confirm(t("Annuler cette demande d'abonnement ?"))) return;
        setPending(true);
        const res = await cancelSubscriptionRequestAction(id);
        setPending(false);
        if (!res.ok) return toast.error(t(res.error));
        toast.success(t(res.message ?? ""));
        router.refresh();
      }}
    >
      {t("Annuler la demande")}
    </Button>
  );
}
