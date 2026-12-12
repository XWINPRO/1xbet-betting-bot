import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { onlinePaymentsEnabled } from "@/lib/server-env";
import { ESCROW_STATUS, PAYOUT_STATUS } from "@/lib/status";
import { EmptyState, Notice, PageContainer, PageHeader, Stat, StatStrip } from "@/components/ui/page";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { getI18n } from "@/i18n/server";
import { CancelWithdrawal, ResolveEscrow, RetryPayout } from "./escrow-actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Argent en ligne") };
}

type Overview = {
  expected_balance: number;
  reserved: number;
  held: number;
  to_send: number;
  platform_share: number;
  commissions: number;
  vendor_balances: number;
  subscriptions_collected: number;
  subscriptions_fees: number;
  orders_collected: number;
  orders_fees: number;
  paid_to_vendors: number;
  refunded_to_customers: number;
  payout_fees: number;
  disputes: number;
  payouts_attention: number;
};

type Dispute = {
  id: string;
  status: keyof typeof ESCROW_STATUS;
  held_amount: number;
  currency: string;
  refund_reason: string | null;
  refund_requested_at: string | null;
  vendor_response: string | null;
  vendor_note: string | null;
  orders: { reference: string; customer_name: string; customer_phone: string } | null;
  stores: { name: string } | null;
};

export default async function AdminEscrowPage() {
  await requireAdmin();
  const { t, f } = await getI18n();
  const supabase = await createSupabaseServerClient();
  const staleBefore = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
  const [{ data: overview }, { data: disputes }, { data: payouts }, { data: recent }, { data: staleRows }] = await Promise.all([
    supabase.rpc("admin_payments_overview"),
    supabase
      .from("order_escrows")
      .select("id, status, held_amount, currency, refund_reason, refund_requested_at, vendor_response, vendor_note, orders(reference, customer_name, customer_phone), stores(name)")
      .in("status", ["refund_requested", "disputed"])
      .order("refund_requested_at", { ascending: true })
      .limit(50),
    supabase
      .from("payouts")
      .select("id, reference, kind, amount, currency, status, service, receiver, receiver_name, attempts, last_error, created_at, stores(name), orders(reference)")
      .in("status", ["needs_attention", "waiting_account", "failed", "pending", "processing", "queued"])
      .order("created_at", { ascending: true })
      .limit(50),
    supabase
      .from("order_escrows")
      .select("id, status, held_amount, payout_amount, commission_amount, currency, created_at, orders(reference), stores(name)")
      .order("created_at", { ascending: false })
      .limit(30),
    // Payées depuis plus de 7 jours et toujours pas livrées : à vérifier avec la boutique et le client
    supabase
      .from("order_escrows")
      .select("id, held_amount, currency, created_at, orders(reference, status, customer_name, customer_phone), stores(name)")
      .eq("status", "held")
      .lt("created_at", staleBefore)
      .order("created_at", { ascending: true })
      .limit(50),
  ]);
  type Stale = {
    id: string;
    held_amount: number;
    currency: string;
    created_at: string;
    orders: { reference: string; status: string; customer_name: string; customer_phone: string } | null;
    stores: { name: string } | null;
  };
  const stale = ((staleRows ?? []) as unknown as Stale[]).filter((e) => e.orders && e.orders.status !== "delivered");
  const o = (overview ?? null) as Overview | null;
  const money = (v: number | undefined) => f.money(Number(v ?? 0), "XAF");

  return (
    <PageContainer>
      <PageHeader
        title={t("Argent en ligne")}
        description={t("Paiements MeSomb des commandes et des abonnements, argent bloqué jusqu'à la réception, versements aux vendeurs et remboursements.")}
      />

      {!onlinePaymentsEnabled ? (
        <Notice tone="warning" className="mb-6">
          {t("Le paiement en ligne n'est pas encore actif : ajoutez les clés MeSomb dans Vercel, puis connectez-le dans Paramètres.")}
        </Notice>
      ) : null}

      {o ? (
        <>
          <StatStrip className="mb-3">
            <Stat label={t("Solde attendu chez MeSomb")} value={money(o.expected_balance)} hint={t("Encaissé − frais − versé − remboursé")} />
            <Stat
              label={t("À ne pas retirer")}
              value={money(o.reserved)}
              tone={o.reserved > 0 ? "warning" : "default"}
              hint={t("Soldes des vendeurs ({amount}), argent bloqué et envois en cours", { amount: money(o.vendor_balances) })}
            />
            <Stat label={t("Votre part")} value={money(o.platform_share)} tone={o.platform_share > 0 ? "success" : "default"} hint={t("Abonnements et commissions, depuis le début")} />
            <Stat label={t("Litiges")} value={o.disputes} tone={o.disputes > 0 ? "danger" : "default"} />
          </StatStrip>
          <p className="mb-6 text-[13px] text-ink-3">
            {t("Quand vous retirez de l'argent de votre compte MeSomb, gardez toujours au moins le montant « À ne pas retirer » : il appartient aux vendeurs (leurs soldes) et aux clients (argent bloqué). Votre part inclut {subs} d'abonnements et {comm} de commissions.", {
              subs: money(o.subscriptions_collected - o.subscriptions_fees),
              comm: money(o.commissions),
            })}
          </p>
        </>
      ) : null}

      <Panel className="mb-6">
        <PanelHeader
          title={t("Litiges à trancher")}
          description={t("Demandes de remboursement refusées par la boutique, ou restées sans réponse 48 heures.")}
        />
        {!disputes?.length ? (
          <EmptyState compact title={t("Aucun litige")} />
        ) : (
          <ul className="divide-y divide-line">
            {(disputes as unknown as Dispute[]).map((d) => (
              <li key={d.id} className="grid gap-4 px-5 py-4 lg:grid-cols-[1fr_340px]">
                <div className="min-w-0 text-[13.5px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{t("Commande {ref}", { ref: d.orders?.reference ?? "" })}</span>
                    <StatusBadge map={ESCROW_STATUS} value={d.status} />
                  </div>
                  <p className="text-ink-3">
                    {d.stores?.name} · {d.orders?.customer_name} ({d.orders?.customer_phone}) · {f.money(d.held_amount, d.currency)}
                  </p>
                  <p className="mt-2">
                    <span className="text-ink-3">{t("Client :")}</span> « {d.refund_reason} »
                  </p>
                  {d.vendor_note ? (
                    <p className="mt-1">
                      <span className="text-ink-3">{t("Boutique :")}</span> « {d.vendor_note} »
                    </p>
                  ) : d.status === "disputed" ? (
                    <p className="mt-1 text-ink-3">{t("La boutique n'a pas répondu.")}</p>
                  ) : (
                    <p className="mt-1 text-ink-3">{t("En attente de la réponse de la boutique.")}</p>
                  )}
                  {d.refund_requested_at ? <p className="mt-1 text-xs text-ink-3">{f.dateTime(d.refund_requested_at)}</p> : null}
                </div>
                <ResolveEscrow escrowId={d.id} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {stale.length ? (
        <Panel className="mb-6">
          <PanelHeader
            title={t("Payées mais pas livrées depuis plus de 7 jours")}
            description={t("Le client n'a pas confirmé la réception et aucun livreur n'a marqué la livraison. Contactez la boutique et le client, puis décidez.")}
          />
          <ul className="divide-y divide-line">
            {stale.map((e) => (
              <li key={e.id} className="grid gap-4 px-5 py-4 lg:grid-cols-[1fr_340px]">
                <div className="min-w-0 text-[13.5px]">
                  <p className="font-medium">{t("Commande {ref}", { ref: e.orders?.reference ?? "" })}</p>
                  <p className="text-ink-3">
                    {e.stores?.name} · {e.orders?.customer_name} ({e.orders?.customer_phone}) · {f.money(e.held_amount, e.currency)}
                  </p>
                  <p className="mt-1 text-xs text-ink-3">{t("Payée le {date}", { date: f.dateTime(e.created_at) })}</p>
                </div>
                <ResolveEscrow escrowId={e.id} />
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel className="mb-6">
        <PanelHeader title={t("Retraits et remboursements en cours")} description={t("Envoyés automatiquement ; un échec est réessayé plusieurs fois avant de vous être signalé.")} />
        {!payouts?.length ? (
          <EmptyState compact title={t("Rien en cours")} />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>{t("Bénéficiaire")}</TH>
                  <TH>{t("Statut")}</TH>
                  <TH align="right">{t("Montant")}</TH>
                  <TH align="right" />
                </tr>
              </THead>
              <tbody>
                {payouts.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <p>
                        {p.kind === "customer_refund" ? t("Remboursement client") : p.kind === "vendor_withdrawal" ? t("Retrait du vendeur") : t("Vendeur")} ·{" "}
                        {(p.stores as { name: string } | null)?.name}
                      </p>
                      <p className="text-xs text-ink-3">
                        {(p.orders as { reference: string } | null)?.reference ?? p.reference} · {p.service ?? "—"} {p.receiver ?? ""}
                      </p>
                    </TD>
                    <TD>
                      <StatusBadge map={PAYOUT_STATUS} value={p.status as keyof typeof PAYOUT_STATUS} />
                      {p.last_error ? <p className="mt-0.5 max-w-[260px] text-xs text-ink-3">{p.last_error}</p> : null}
                    </TD>
                    <TD align="right" className="font-medium">
                      {f.money(p.amount, p.currency)}
                    </TD>
                    <TD align="right">
                      <div className="flex justify-end gap-2">
                        {["needs_attention", "failed"].includes(p.status) ? <RetryPayout payoutId={p.id} /> : null}
                        {p.kind === "vendor_withdrawal" && ["needs_attention", "failed", "queued"].includes(p.status) ? <CancelWithdrawal payoutId={p.id} /> : null}
                      </div>
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <Panel>
        <PanelHeader title={t("Dernières ventes payées en ligne")} />
        {!recent?.length ? (
          <EmptyState compact title={t("Aucune vente payée en ligne pour l'instant")} />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>{t("Commande")}</TH>
                  <TH>{t("Statut")}</TH>
                  <TH align="right">{t("Payé")}</TH>
                  <TH align="right">{t("Commission")}</TH>
                </tr>
              </THead>
              <tbody>
                {recent.map((e) => (
                  <TR key={e.id}>
                    <TD>
                      {(e.orders as { reference: string } | null)?.reference}
                      <div className="text-xs text-ink-3">
                        {(e.stores as { name: string } | null)?.name} · {f.date(e.created_at)}
                      </div>
                    </TD>
                    <TD>
                      <StatusBadge map={ESCROW_STATUS} value={e.status as keyof typeof ESCROW_STATUS} />
                    </TD>
                    <TD align="right">{f.money(e.held_amount, e.currency)}</TD>
                    <TD align="right">{Number(e.commission_amount) > 0 ? f.money(e.commission_amount, e.currency) : "—"}</TD>
                  </TR>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <p className="mt-6 text-[13px] text-ink-3">
        <Link href="/admin/payments" className="underline underline-offset-2">
          {t("Voir toutes les transactions")}
        </Link>
      </p>
    </PageContainer>
  );
}
