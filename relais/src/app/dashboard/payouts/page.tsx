import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getStoreContext } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStorePlan } from "@/lib/data/plan";
import { onlinePaymentsEnabled } from "@/lib/server-env";
import { ESCROW_STATUS, PAYOUT_STATUS } from "@/lib/status";
import { EmptyState, Notice, PageContainer, PageHeader, Stat, StatStrip } from "@/components/ui/page";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { getI18n } from "@/i18n/server";
import { PayoutAccountForm, RefundResponse, WithdrawButton } from "./payout-forms";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Paiements en ligne") };
}

type EscrowRow = {
  id: string;
  order_id: string;
  status: keyof typeof ESCROW_STATUS;
  currency: string;
  held_amount: number;
  provider_fees: number;
  commission_percent: number;
  commission_amount: number;
  payout_amount: number;
  release_after: string | null;
  refund_reason: string | null;
  refund_requested_at: string | null;
  vendor_note: string | null;
  created_at: string;
  orders: { reference: string; customer_name: string; status: string } | null;
};

export default async function PayoutsPage() {
  const ctx = await getStoreContext();
  if (!ctx.can("orders.edit") && !ctx.can("stats.view")) redirect("/dashboard?denied=1");
  const { t, f } = await getI18n();
  const supabase = await createSupabaseServerClient();

  const [plan, { data: setting }, { data: escrows }, { data: payouts }, account, { data: balanceData }] = await Promise.all([
    getStorePlan(ctx.storeId),
    supabase.from("platform_settings").select("value").eq("key", "payments.free_commission_percent").maybeSingle(),
    supabase
      .from("order_escrows")
      .select(
        "id, order_id, status, currency, held_amount, provider_fees, commission_percent, commission_amount, payout_amount, release_after, refund_reason, refund_requested_at, vendor_note, created_at, orders(reference, customer_name, status)",
      )
      .eq("store_id", ctx.storeId)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("payouts")
      .select("id, reference, kind, amount, currency, status, service, receiver, provider_fee, last_error, created_at, completed_at, orders(reference)")
      .eq("store_id", ctx.storeId)
      .in("kind", ["vendor_withdrawal", "vendor_release"])
      .order("created_at", { ascending: false })
      .limit(30),
    ctx.isOwner ? supabase.rpc("get_store_payout_account", { p_store_id: ctx.storeId }).then((r) => r.data) : Promise.resolve(null),
    supabase.rpc("get_store_balance", { p_store_id: ctx.storeId }),
  ]);

  const rows = (escrows ?? []) as unknown as EscrowRow[];
  const currency = rows[0]?.currency ?? "XAF";
  const balance = (balanceData ?? { available: 0, held: 0, withdrawing: 0, withdrawn: 0, min_withdrawal: 500 }) as {
    available: number;
    held: number;
    withdrawing: number;
    withdrawn: number;
    min_withdrawal: number;
  };
  const available = Number(balance.available);
  const minimum = Number(balance.min_withdrawal);
  const requests = rows.filter((e) => e.status === "refund_requested");
  const commission = plan.code === "free" ? Number(setting?.value ?? 5) : 0;
  const acct = account as { service: "MTN" | "ORANGE"; phone: string; holder_name: string } | null;

  return (
    <PageContainer>
      <PageHeader
        title={t("Paiements en ligne")}
        description={t("L'argent payé en ligne par vos clients est protégé jusqu'à la réception, puis ajouté à votre solde. Vous le retirez quand vous voulez sur votre Orange Money ou MTN.")}
      />

      {!onlinePaymentsEnabled ? (
        <Notice tone="neutral" className="mb-6">
          {t("Le paiement en ligne n'est pas encore activé sur la plateforme. Vos clients paient à la livraison en attendant.")}
        </Notice>
      ) : null}

      <Notice tone="accent" className="mb-6" title={t("Comment ça marche")}>
        {commission > 0
          ? t("1. Le client paie en ligne : l'argent est conservé par la plateforme. 2. Le livreur marque la commande livrée, puis le client confirme la réception depuis son téléphone (il a 48 heures pour signaler un problème). 3. Dès qu'il confirme, ou à la fin du délai, l'argent s'ajoute à votre solde, moins les frais de paiement et la commission de {pct} % du plan gratuit. 4. Vous retirez votre solde quand vous voulez avec « Retirer mon argent ».", { pct: commission })
          : t("1. Le client paie en ligne : l'argent est conservé par la plateforme. 2. Le livreur marque la commande livrée, puis le client confirme la réception depuis son téléphone (il a 48 heures pour signaler un problème). 3. Dès qu'il confirme, ou à la fin du délai, l'argent s'ajoute à votre solde, moins les frais de paiement. 4. Vous retirez votre solde quand vous voulez avec « Retirer mon argent ».")}
        {commission > 0 ? (
          <>
            {" "}
            <Link href="/dashboard/billing" className="font-medium underline underline-offset-2">
              {t("Un plan payant supprime la commission.")}
            </Link>
          </>
        ) : null}
      </Notice>

      <Panel className="mb-6">
        <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[13px] font-medium text-ink-3">{t("Solde disponible")}</p>
            <p className="text-3xl font-semibold tabular">{f.money(available, currency)}</p>
            <p className="mt-1 text-[13px] text-ink-3">
              {ctx.isOwner
                ? !acct
                  ? t("Enregistrez d'abord le numéro qui reçoit vos retraits, plus bas.")
                  : available < minimum
                    ? t("Retrait possible à partir de {amount}.", { amount: f.money(minimum, currency) })
                    : t("Vous pouvez retirer tout ou partie de ce montant.")
                : t("Seul le propriétaire de la boutique peut retirer le solde.")}
            </p>
          </div>
          {ctx.isOwner ? <WithdrawButton available={available} minimum={minimum} currency={currency} account={acct} /> : null}
        </div>
      </Panel>

      <StatStrip className="mb-6">
        <Stat label={t("Bloqué jusqu'à la réception")} value={f.money(balance.held, currency)} tone={Number(balance.held) > 0 ? "accent" : "default"} />
        <Stat label={t("Retrait en cours")} value={f.money(balance.withdrawing, currency)} />
        <Stat label={t("Déjà retiré")} value={f.money(balance.withdrawn, currency)} tone={Number(balance.withdrawn) > 0 ? "success" : "default"} />
        <Stat label={t("Commission")} value={commission > 0 ? `${commission} %` : t("Aucune")} hint={commission > 0 ? t("Plan gratuit") : t("Plan payant")} />
      </StatStrip>

      {ctx.isOwner ? (
        <Panel className="mb-6">
          <PanelHeader
            title={t("Numéro qui reçoit vos retraits")}
            description={t("Seul le propriétaire de la boutique peut le modifier. Chaque modification est enregistrée.")}
          />
          {available > 0 && !acct ? (
            <div className="px-5 pt-4">
              <Notice tone="warning">{t("De l'argent vous attend : enregistrez votre numéro pour pouvoir le retirer.")}</Notice>
            </div>
          ) : null}
          <PayoutAccountForm initial={acct} />
        </Panel>
      ) : null}

      {requests.length ? (
        <Panel className="mb-6">
          <PanelHeader
            title={t("Demandes de remboursement à traiter")}
            description={t("Sans réponse de votre part sous 48 heures, l'administration tranche.")}
          />
          <ul className="divide-y divide-line">
            {requests.map((e) => (
              <li key={e.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 text-[13.5px]">
                  <Link href={`/dashboard/orders/${e.order_id}`} className="font-medium hover:underline">
                    {t("Commande {ref}", { ref: e.orders?.reference ?? "" })}
                  </Link>
                  <span className="text-ink-3"> · {e.orders?.customer_name} · {f.money(e.held_amount, e.currency)}</span>
                  <p className="mt-1 text-ink-2">« {e.refund_reason} »</p>
                  {e.refund_requested_at ? <p className="text-xs text-ink-3">{f.dateTime(e.refund_requested_at)}</p> : null}
                </div>
                {ctx.can("orders.edit") ? <RefundResponse orderId={e.order_id} /> : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel className="mb-6">
        <PanelHeader title={t("Ventes payées en ligne")} />
        {!rows.length ? (
          <EmptyState compact title={t("Aucune vente payée en ligne pour l'instant")} />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>{t("Commande")}</TH>
                  <TH>{t("Statut")}</TH>
                  <TH align="right">{t("Payé")}</TH>
                  <TH align="right" className="hidden md:table-cell">{t("Frais et commission")}</TH>
                  <TH align="right">{t("Pour vous")}</TH>
                </tr>
              </THead>
              <tbody>
                {rows.map((e) => {
                  const settled = ["releasing", "released"].includes(e.status);
                  const commissionAmount = settled ? Number(e.commission_amount) : Math.round((Number(e.held_amount) * Number(e.commission_percent)) / 100);
                  const deductions = Number(e.provider_fees) + commissionAmount;
                  const forYou = ["refunding", "refunded"].includes(e.status) ? 0 : settled ? Number(e.payout_amount) : Math.max(Number(e.held_amount) - deductions, 0);
                  return (
                    <TR key={e.id}>
                      <TD>
                        <Link href={`/dashboard/orders/${e.order_id}`} className="font-medium hover:underline">
                          {e.orders?.reference}
                        </Link>
                        <div className="text-xs text-ink-3">{f.date(e.created_at)}</div>
                      </TD>
                      <TD>
                        <StatusBadge map={ESCROW_STATUS} value={e.status} />
                        {e.status === "held" && e.release_after ? (
                          <div className="mt-0.5 text-xs text-ink-3">{t("Ajouté au solde au plus tard le {date}", { date: f.dateTime(e.release_after) })}</div>
                        ) : null}
                      </TD>
                      <TD align="right">{f.money(e.held_amount, e.currency)}</TD>
                      <TD align="right" className="hidden text-ink-3 md:table-cell">
                        {deductions > 0 ? `− ${f.money(deductions, e.currency)}` : "—"}
                      </TD>
                      <TD align="right" className="font-medium">
                        {f.money(forYou, e.currency)}
                      </TD>
                    </TR>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <Panel>
        <PanelHeader title={t("Vos retraits")} />
        {!payouts?.length ? (
          <EmptyState compact title={t("Aucun retrait pour l'instant")} />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>{t("Date")}</TH>
                  <TH>{t("Vers")}</TH>
                  <TH>{t("Statut")}</TH>
                  <TH align="right">{t("Montant")}</TH>
                </tr>
              </THead>
              <tbody>
                {payouts.map((p) => (
                  <TR key={p.id}>
                    <TD className="text-ink-3">{f.dateTime(p.completed_at ?? p.created_at)}</TD>
                    <TD>
                      {p.receiver ? (
                        <span className="tabular">
                          {p.service === "MTN" ? "MTN" : p.service === "ORANGE" ? "Orange" : ""} {String(p.receiver).replace(/^\+237/, "")}
                        </span>
                      ) : (
                        "—"
                      )}
                      {p.kind === "vendor_release" && p.orders ? (
                        <div className="text-xs text-ink-3">{t("Commande {ref}", { ref: (p.orders as { reference: string }).reference })}</div>
                      ) : null}
                    </TD>
                    <TD>
                      <StatusBadge map={PAYOUT_STATUS} value={p.status as keyof typeof PAYOUT_STATUS} />
                      {p.status === "needs_attention" || p.status === "failed" ? (
                        <div className="mt-0.5 text-xs text-ink-3">{t("L'équipe de la plateforme s'en occupe.")}</div>
                      ) : null}
                    </TD>
                    <TD align="right" className="font-medium">
                      {f.money(p.amount, p.currency)}
                      {Number(p.provider_fee) > 0 ? (
                        <div className="text-xs font-normal text-ink-3">{t("frais {amount}", { amount: f.money(Number(p.provider_fee), p.currency) })}</div>
                      ) : null}
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>
    </PageContainer>
  );
}
