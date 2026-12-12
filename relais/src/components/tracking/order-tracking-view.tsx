"use client";

import * as React from "react";
import { toast } from "sonner";
import { Check, CircleAlert, MessageCircle, RefreshCw, Smartphone } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { checkPaymentAction, payOrderAction } from "@/lib/actions/payments";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/page";
import { TrackingView } from "@/components/tracking/tracking-view";
import { EscrowPanel, readBuyerKey, saveBuyerKey } from "@/components/tracking/escrow-panel";
import { whatsappUrl } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import { msg } from "@/i18n/msg";
import { useI18n } from "@/i18n/client";
import type { OrderStatus, OrderTrackingPayload, PaymentMethod, TrackingPayload } from "@/types/domain";

const RANK: Record<OrderStatus, number> = {
  awaiting_payment: 0,
  new: 1,
  confirmed: 2,
  awaiting_arrival: 2,
  preparing: 3,
  ready_for_pickup: 4,
  handed_to_courier: 5,
  in_transit: 5,
  delivery_failed: 5,
  delivered: 6,
  cancelled: -1,
};

const HEADLINE: Record<OrderStatus, string> = {
  awaiting_payment: msg("En attente de votre paiement"),
  new: msg("Commande reçue"),
  confirmed: msg("Commande confirmée"),
  awaiting_arrival: msg("Précommande confirmée"),
  preparing: msg("Commande en préparation"),
  ready_for_pickup: msg("Commande prête"),
  handed_to_courier: msg("Colis remis au livreur"),
  in_transit: msg("Votre livreur est en route"),
  delivered: msg("Commande livrée"),
  delivery_failed: msg("La livraison n'a pas pu être effectuée"),
  cancelled: msg("Commande annulée"),
};

type PayStage = "idle" | "starting" | "waiting" | "confirmed" | "failed";

function useCountdown(dueAt: string | null, serverTime: string) {
  const skew = React.useMemo(() => Date.now() - new Date(serverTime).getTime(), [serverTime]);
  const [now, setNow] = React.useState<number | null>(null);
  React.useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!dueAt || now === null) return null;
  return Math.max(0, Math.round((new Date(dueAt).getTime() - (now - skew)) / 1000));
}

export function OrderTrackingView({
  token,
  initial,
  paymentsEnabled,
  initialIsBuyer = false,
}: {
  token: string;
  initial: OrderTrackingPayload;
  paymentsEnabled: boolean;
  initialIsBuyer?: boolean;
}) {
  const { t, f } = useI18n();
  const [data, setData] = React.useState(initial);
  const [refreshing, setRefreshing] = React.useState(false);
  const [stage, setStage] = React.useState<PayStage>("idle");
  const [method, setMethod] = React.useState<PaymentMethod>(initial.payment.method === "orange_money" ? "orange_money" : "mtn_momo");
  const [phone, setPhone] = React.useState("");
  const [payError, setPayError] = React.useState<string | null>(null);
  const [showBalance, setShowBalance] = React.useState(false);
  const supabase = React.useMemo(() => getSupabaseBrowserClient(), []);
  const autoStarted = React.useRef(false);

  const reload = React.useCallback(async () => {
    setRefreshing(true);
    const { data: next } = await supabase.rpc("get_order_tracking", { p_token: token });
    setRefreshing(false);
    if (next) setData(next as unknown as OrderTrackingPayload);
  }, [supabase, token]);

  // Temps réel : la base signale un changement, la page relit l'état officiel.
  React.useEffect(() => {
    const channel = supabase.channel(`order:${token}`).on("broadcast", { event: "changed" }, () => void reload()).subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, token, reload]);

  const closed = data.status === "delivered" || data.status === "cancelled";
  React.useEffect(() => {
    if (closed) return;
    const id = setInterval(() => document.visibilityState === "visible" && void reload(), 30_000);
    return () => clearInterval(id);
  }, [closed, reload]);

  // Vérifie un paiement en cours (page rouverte, validation faite ailleurs…).
  const check = React.useCallback(async () => {
    const res = await checkPaymentAction(token);
    if (!res.ok) return "pending" as const;
    if (res.data.state === "confirmed") {
      setStage("confirmed");
      toast.success(t("Paiement reçu. Merci !"));
      void reload();
    } else if (res.data.state === "failed") {
      setStage("failed");
      void reload();
    }
    return res.data.state;
  }, [token, reload, t]);

  React.useEffect(() => {
    if (!paymentsEnabled) return;
    if (initial.payment.status === "pending" || initial.status === "awaiting_payment") void check();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pendant l'attente de validation sur le téléphone : vérification toutes les 5 s pendant 4 min.
  React.useEffect(() => {
    if (stage !== "waiting") return;
    let n = 0;
    const id = setInterval(async () => {
      n++;
      const state = await check();
      if (state === "confirmed" || state === "failed" || n >= 48) clearInterval(id);
    }, 5000);
    return () => clearInterval(id);
  }, [stage, check]);

  const pay = React.useCallback(
    async (m: PaymentMethod, p: string) => {
      setPayError(null);
      setStage("starting");
      const res = await payOrderAction(token, { method: m, phone: p, key: readBuyerKey(token) });
      if (!res.ok) {
        setStage("idle");
        setPayError(res.error);
        return;
      }
      if (res.data?.key) saveBuyerKey(token, res.data.key);
      setStage("waiting");
      void reload();
    },
    [token, reload],
  );

  // Arrivée depuis la boutique juste après la commande : la demande de paiement part toute seule.
  React.useEffect(() => {
    type Saved = { method?: string; phone?: string; auto?: boolean };
    let saved: Saved | null = null;
    try {
      const raw = sessionStorage.getItem(`relais-pay:${token}`);
      if (raw) {
        saved = JSON.parse(raw) as Saved;
        sessionStorage.setItem(`relais-pay:${token}`, JSON.stringify({ ...saved, auto: false }));
      }
    } catch {
      saved = null;
    }
    if (saved?.phone) setPhone(saved.phone);
    if (saved?.method === "orange_money" || saved?.method === "mtn_momo") setMethod(saved.method);
    if (saved?.auto && saved.phone && paymentsEnabled && initial.status === "awaiting_payment" && !autoStarted.current) {
      autoStarted.current = true;
      void pay(saved.method === "orange_money" ? "orange_money" : "mtn_momo", saved.phone);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const secondsLeft = useCountdown(data.status === "awaiting_payment" ? data.payment.due_at : null, data.server_time);
  const pay0 = data.payment;
  const dueNow = data.status === "awaiting_payment" ? (pay0.plan === "deposit" && pay0.paid === 0 ? Math.min(pay0.deposit_amount, pay0.remaining) : pay0.remaining) : pay0.remaining;
  const isPreorder = data.items.some((i) => i.preorder);
  const rank = RANK[data.status];
  const eventAt = (s: OrderStatus) => data.events.find((e) => e.status === s)?.at ?? null;
  const paidAt = data.events.find((e) => e.payment_status === "paid" || e.payment_status === "partial")?.at ?? null;

  const steps: { key: string; label: string; done: boolean; at: string | null; note?: string | null }[] = [
    { key: "received", label: t("Commande reçue"), done: true, at: data.created_at },
    ...(pay0.plan !== "on_delivery"
      ? [{ key: "paid", label: pay0.plan === "deposit" ? t("Acompte payé") : t("Paiement reçu"), done: pay0.status === "paid" || pay0.status === "partial", at: paidAt }]
      : []),
    ...(isPreorder
      ? [
          {
            key: "arrival",
            label: t("Arrivée du lot"),
            done: rank >= 2 && data.status !== "awaiting_arrival",
            at: data.status === "awaiting_arrival" ? null : eventAt("confirmed"),
            note: data.status === "awaiting_arrival" && data.preorder_eta ? t("Prévue le {date}", { date: f.date(data.preorder_eta) }) : null,
          },
        ]
      : []),
    { key: "confirmed", label: t("Commande confirmée"), done: rank >= 2 && data.status !== "awaiting_arrival", at: eventAt("confirmed") },
    { key: "preparing", label: t("En préparation"), done: rank >= 3, at: eventAt("preparing") },
    data.delivery_mode === "pickup"
      ? { key: "ready", label: t("Prête à retirer en boutique"), done: rank >= 4, at: eventAt("ready_for_pickup") }
      : { key: "shipping", label: t("En livraison"), done: rank >= 5, at: eventAt("handed_to_courier") ?? eventAt("in_transit") },
    { key: "delivered", label: data.delivery_mode === "pickup" ? t("Retirée") : t("Livrée"), done: rank >= 6, at: eventAt("delivered") },
  ];
  const currentIndex = steps.findIndex((s) => !s.done);
  const contact = data.store.whatsapp;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-lg border border-line bg-surface p-5 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-ink-3">
              {t("Commande {ref}", { ref: data.reference })}
              {data.store.name ? ` · ${data.store.name}` : ""}
            </p>
            <h1 className="mt-1 text-lg font-semibold tracking-[-0.01em]">{t(HEADLINE[data.status])}</h1>
            {data.status === "awaiting_arrival" && data.preorder_eta ? (
              <p className="mt-0.5 text-[13px] text-ink-2">{t("Arrivée du lot prévue le {date}. Vous serez livré(e) dès réception.", { date: f.date(data.preorder_eta) })}</p>
            ) : null}
          </div>
          <Button size="icon" variant="ghost" onClick={() => void reload()} aria-label={t("Actualiser")} loading={refreshing}>
            {!refreshing ? <RefreshCw /> : null}
          </Button>
        </div>

        {data.status === "cancelled" ? (
          <Notice tone="neutral" className="mt-4" icon={<CircleAlert />}>
            {data.escrow
              ? t("Cette commande a été annulée. Votre paiement en ligne vous est remboursé automatiquement sur le numéro qui a payé.")
              : t("Cette commande a été annulée. Si vous avez payé, la boutique vous rembourse ; contactez-la au besoin.")}
          </Notice>
        ) : (
          <ol className="mt-5 flex flex-col">
            {steps.map((step, i) => {
              const current = i === currentIndex;
              return (
                <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < steps.length - 1 ? <span className={cn("absolute top-5 left-[9px] h-[calc(100%-12px)] w-0.5", steps[i + 1]?.done ? "bg-ink" : "bg-line")} aria-hidden /> : null}
                  <span
                    className={cn(
                      "relative z-[1] flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                      step.done ? "border-ink bg-ink text-white" : "border-line-strong bg-surface",
                      current && "ring-4 ring-accent/15",
                    )}
                  >
                    {step.done ? <Check className="size-3" strokeWidth={3} /> : null}
                  </span>
                  <div className="-mt-0.5 min-w-0">
                    <p className={cn("text-[14px]", step.done ? "font-medium text-ink" : current ? "font-medium text-ink-2" : "text-ink-3")}>{step.label}</p>
                    {step.done && step.at ? <p className="text-xs text-ink-3">{f.dateTime(step.at)}</p> : null}
                    {!step.done && step.note ? <p className="text-xs text-ink-3">{step.note}</p> : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {data.escrow && data.status !== "awaiting_payment" ? (
        <EscrowPanel
          token={token}
          status={data.status}
          escrow={data.escrow}
          currency={data.currency}
          initialIsBuyer={initialIsBuyer}
          onChanged={() => void reload()}
        />
      ) : null}

      {data.status === "awaiting_payment" ? (
        <section className="rounded-lg border-2 border-ink bg-surface p-5 shadow-xs">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold">{pay0.plan === "deposit" ? t("Payer l'acompte") : t("Payer la commande")}</h2>
            <p className="text-lg font-semibold tabular">{f.money(dueNow, data.currency)}</p>
          </div>
          {secondsLeft !== null ? (
            <p className={cn("mt-1 text-[13px]", secondsLeft < 120 ? "text-danger-ink" : "text-ink-3")}>
              {secondsLeft > 0
                ? t("Article réservé encore {time}. Passé ce délai, la commande est annulée.", { time: `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}` })
                : t("Délai dépassé : si vous venez de payer, patientez quelques instants.")}
            </p>
          ) : null}

          {!paymentsEnabled ? (
            <Notice tone="warning" className="mt-4">
              {t("Le paiement en ligne n'est pas disponible pour le moment. Contactez la boutique sur WhatsApp pour payer.")}
            </Notice>
          ) : stage === "waiting" ? (
            <div className="mt-4 flex flex-col gap-3">
              <Notice tone="accent" icon={<Smartphone />}>
                {t("Une demande de paiement de {amount} vient d'être envoyée sur votre téléphone. Validez-la avec votre code secret Mobile Money.", { amount: f.money(dueNow, data.currency) })}
              </Notice>
              <p className="text-xs text-ink-3">{t("Cette page se met à jour toute seule dès que le paiement est reçu.")}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => void check()}>
                  {t("J'ai validé le paiement")}
                </Button>
                <Button variant="ghost" onClick={() => setStage("idle")}>
                  {t("Changer de numéro ou d'opérateur")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {stage === "failed" ? <Notice tone="danger">{t("Le paiement n'a pas abouti. Vérifiez votre solde et réessayez.")}</Notice> : null}
              {payError ? <Notice tone="danger">{t(payError)}</Notice> : null}
              <div className="grid grid-cols-2 gap-2">
                {(["mtn_momo", "orange_money"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={cn("h-11 rounded-md border text-[13.5px] font-medium", method === m ? "border-ink bg-ink text-white" : "border-line-strong")}
                  >
                    {m === "mtn_momo" ? "MTN MoMo" : "Orange Money"}
                  </button>
                ))}
              </div>
              <Field label={t("Numéro qui paie")} htmlFor="pay-phone" hint={t("Le numéro {op} sur lequel vous allez valider.", { op: method === "mtn_momo" ? "MTN" : "Orange" })}>
                <Input id="pay-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="6XX XX XX XX" />
              </Field>
              <Button size="lg" variant="primary" loading={stage === "starting"} disabled={phone.replace(/\D/g, "").length < 9} onClick={() => void pay(method, phone)}>
                {t("Payer {amount}", { amount: f.money(dueNow, data.currency) })}
              </Button>
            </div>
          )}
        </section>
      ) : null}

      <section className="rounded-lg border border-line bg-surface p-5 shadow-xs">
        <h2 className="text-[14px] font-semibold">{t("Votre commande")}</h2>
        <ul className="mt-3 divide-y divide-line text-[13.5px]">
          {data.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-3 py-2">
              <span className="min-w-0">
                {item.quantity} × {item.name}
                {item.variant ? <span className="text-ink-3"> ({item.variant})</span> : null}
                {item.preorder ? <span className="ml-1.5 rounded-xs bg-subtle px-1 py-px text-[11px] text-ink-2">{t("Précommande")}</span> : null}
              </span>
              <span className="tabular shrink-0">{f.money(item.unit_price * item.quantity, data.currency)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-2 space-y-1 border-t border-line pt-3 text-[13.5px]">
          <div className="flex justify-between font-semibold">
            <dt>{t("Total")}</dt>
            <dd className="tabular">{f.money(pay0.total, data.currency)}</dd>
          </div>
          {pay0.paid > 0 ? (
            <div className="flex justify-between text-success">
              <dt>{t("Déjà payé")}</dt>
              <dd className="tabular">{f.money(pay0.paid, data.currency)}</dd>
            </div>
          ) : null}
          {pay0.remaining > 0 && data.status !== "awaiting_payment" && data.status !== "cancelled" ? (
            <div className="flex justify-between">
              <dt className="text-ink-2">{data.delivery_mode === "pickup" ? t("Reste à payer au retrait") : t("Reste à payer à la livraison")}</dt>
              <dd className="tabular font-medium">{f.money(pay0.remaining, data.currency)}</dd>
            </div>
          ) : null}
        </dl>
        {paymentsEnabled && pay0.remaining > 0 && pay0.plan !== "on_delivery" && !["awaiting_payment", "cancelled", "delivered"].includes(data.status) ? (
          showBalance ? (
            <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
              {payError ? <Notice tone="danger">{t(payError)}</Notice> : null}
              {stage === "waiting" ? (
                <Notice tone="accent" icon={<Smartphone />}>
                  {t("Une demande de paiement de {amount} vient d'être envoyée sur votre téléphone. Validez-la avec votre code secret Mobile Money.", { amount: f.money(pay0.remaining, data.currency) })}
                </Notice>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {(["mtn_momo", "orange_money"] as const).map((m) => (
                      <button key={m} type="button" onClick={() => setMethod(m)} className={cn("h-10 rounded-md border text-[13px] font-medium", method === m ? "border-ink bg-ink text-white" : "border-line-strong")}>
                        {m === "mtn_momo" ? "MTN MoMo" : "Orange Money"}
                      </button>
                    ))}
                  </div>
                  <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="6XX XX XX XX" aria-label={t("Numéro qui paie")} />
                  <Button variant="primary" loading={stage === "starting"} disabled={phone.replace(/\D/g, "").length < 9} onClick={() => void pay(method, phone)}>
                    {t("Payer {amount}", { amount: f.money(pay0.remaining, data.currency) })}
                  </Button>
                </>
              )}
            </div>
          ) : (
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => setShowBalance(true)}>
              {t("Payer le reste maintenant")}
            </Button>
          )
        ) : null}
      </section>

      {data.delivery && data.delivery_token ? <TrackingView token={data.delivery_token} initial={data.delivery as TrackingPayload} /> : null}

      {contact ? (
        <Button asChild variant="whatsapp" className="self-start">
          <a href={whatsappUrl(contact, t("Bonjour, j'ai une question sur ma commande {ref}.", { ref: data.reference })) ?? "#"} target="_blank" rel="noopener noreferrer">
            <MessageCircle /> {t("Contacter la boutique")}
          </a>
        </Button>
      ) : null}
    </div>
  );
}
