"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { requestWithdrawalAction, respondRefundAction, setPayoutAccountAction } from "@/lib/actions/escrow";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/page";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/client";

/** Numéro Mobile Money qui reçoit l'argent des ventes en ligne (propriétaire). */
export function PayoutAccountForm({ initial }: { initial: { service: "MTN" | "ORANGE"; phone: string; holder_name: string } | null }) {
  const { t } = useI18n();
  const router = useRouter();
  const [editing, setEditing] = React.useState(!initial);
  const [service, setService] = React.useState<"MTN" | "ORANGE">(initial?.service ?? "MTN");
  const [phone, setPhone] = React.useState(initial?.phone.replace(/^\+237/, "") ?? "");
  const [name, setName] = React.useState(initial?.holder_name ?? "");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  if (!editing && initial) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="text-[13.5px]">
          <p className="font-medium">
            {initial.service === "MTN" ? "MTN MoMo" : "Orange Money"} · <span className="tabular">{initial.phone.replace(/^\+237/, "")}</span>
          </p>
          <p className="text-ink-3">{t("Titulaire : {name}", { name: initial.holder_name })}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
          {t("Modifier")}
        </Button>
      </div>
    );
  }

  async function save() {
    setPending(true);
    setError(null);
    const res = await setPayoutAccountAction({ service, phone, holder_name: name });
    setPending(false);
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {});
      setError(res.error);
      return;
    }
    toast.success(t(res.message ?? ""));
    setErrors({});
    setEditing(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4 px-5 py-4">
      {error ? <Notice tone="danger">{t(error)}</Notice> : null}
      <div className="grid grid-cols-2 gap-2">
        {(["MTN", "ORANGE"] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={service === s}
            onClick={() => setService(s)}
            className={cn("h-10 rounded-md border text-[13.5px] font-medium", service === s ? "border-ink bg-ink text-white" : "border-line-strong")}
          >
            {s === "MTN" ? "MTN MoMo" : "Orange Money"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Numéro")} htmlFor="payout-phone" error={errors.phone}>
          <Input id="payout-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="6XX XX XX XX" />
        </Field>
        <Field label={t("Nom du titulaire")} htmlFor="payout-name" error={errors.holder_name} hint={t("Tel qu'il apparaît sur le compte Mobile Money.")}>
          <Input id="payout-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button variant="primary" loading={pending} onClick={() => void save()}>
          {t("Enregistrer")}
        </Button>
        {initial ? (
          <Button variant="ghost" onClick={() => setEditing(false)}>
            {t("Annuler")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Bouton « Retirer » : le propriétaire envoie tout ou partie de son solde sur son numéro. */
export function WithdrawButton({
  available,
  minimum,
  currency,
  account,
}: {
  available: number;
  minimum: number;
  currency: string;
  account: { service: "MTN" | "ORANGE"; phone: string; holder_name: string } | null;
}) {
  const { t, f } = useI18n();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [amount, setAmount] = React.useState(String(Math.floor(available)));
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const value = Math.floor(Number(amount.replace(/\s/g, "")) || 0);
  const tooSmall = value < minimum;
  const tooBig = value > available;

  async function submit() {
    setPending(true);
    setError(null);
    const res = await requestWithdrawalAction(value);
    setPending(false);
    if (!res.ok) return setError(res.error);
    toast.success(t(res.message ?? ""));
    setOpen(false);
    router.refresh();
  }

  const disabled = !account || available < minimum;
  return (
    <>
      <Button
        variant="primary"
        disabled={disabled}
        onClick={() => {
          setAmount(String(Math.floor(available)));
          setError(null);
          setOpen(true);
        }}
      >
        {t("Retirer mon argent")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t("Retirer de l'argent")}
          description={
            account
              ? t("Vers {operator} · {phone} ({name})", {
                  operator: account.service === "MTN" ? "MTN MoMo" : "Orange Money",
                  phone: account.phone.replace(/^\+237/, ""),
                  name: account.holder_name,
                })
              : undefined
          }
          size="sm"
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                {t("Annuler")}
              </Button>
              <Button variant="primary" loading={pending} disabled={tooSmall || tooBig} onClick={() => void submit()}>
                {t("Retirer {amount}", { amount: f.money(value, currency) })}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            {error ? <Notice tone="danger">{t(error)}</Notice> : null}
            <Field
              label={t("Montant")}
              htmlFor="withdraw-amount"
              error={tooBig ? t("Votre solde disponible ne suffit pas pour ce retrait.") : tooSmall ? t("Minimum : {amount}.", { amount: f.money(minimum, currency) }) : undefined}
              hint={t("Disponible : {amount}", { amount: f.money(available, currency) })}
            >
              <Input id="withdraw-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d\s]/g, ""))} />
            </Field>
            <button type="button" className="self-start text-[13px] font-medium text-accent hover:underline" onClick={() => setAmount(String(Math.floor(available)))}>
              {t("Tout retirer")}
            </button>
            <p className="text-[13px] text-ink-3">
              {t("Le montant arrive en entier sur votre numéro, en général en quelques minutes. Les frais de l'opérateur pour cet envoi sont ensuite retirés de votre solde.")}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Réponse du vendeur à une demande de remboursement. */
export function RefundResponse({ orderId }: { orderId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [refusing, setRefusing] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [pending, setPending] = React.useState<"accept" | "refuse" | null>(null);

  async function respond(accept: boolean) {
    if (accept && !window.confirm(t("Rembourser le client ? L'argent de cette vente lui sera renvoyé et vous ne le recevrez pas. Si la commande n'est pas encore livrée, elle sera annulée."))) return;
    setPending(accept ? "accept" : "refuse");
    const res = await respondRefundAction(orderId, accept, note);
    setPending(null);
    if (!res.ok) return toast.error(t(res.error));
    toast.success(t(res.message ?? ""));
    router.refresh();
  }

  if (refusing) {
    return (
      <div className="flex flex-col gap-2">
        <Field label={t("Pourquoi refusez-vous ?")} htmlFor={`refuse-${orderId}`} hint={t("L'administration lira votre réponse et celle du client avant de trancher.")}>
          <Textarea id={`refuse-${orderId}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
        </Field>
        <div className="flex gap-2">
          <Button size="sm" variant="danger" loading={pending === "refuse"} disabled={note.trim().length < 3} onClick={() => void respond(false)}>
            {t("Refuser le remboursement")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRefusing(false)}>
            {t("Annuler")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" loading={pending === "accept"} onClick={() => void respond(true)}>
        {t("Rembourser le client")}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setRefusing(true)}>
        {t("Refuser")}
      </Button>
    </div>
  );
}
