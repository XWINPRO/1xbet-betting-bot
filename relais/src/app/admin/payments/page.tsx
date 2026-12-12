import { getI18n } from "@/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PAYMENT_METHOD, TRANSACTION_STATUS } from "@/lib/status";
import { pageNumber } from "@/lib/search";
import { param } from "@/lib/utils";
import { EmptyState, Notice, PageContainer, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { TransactionActions } from "@/components/admin/tx-actions";
import type { TransactionStatus } from "@/types/domain";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Paiements") };
}
const PAGE = 30;

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { t, tn, f } = await getI18n();
  const sp = await searchParams;
  const tab = param(sp.tab) ?? "pending";
  const page = pageNumber(param(sp.page));
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("transactions")
    .select("id, amount, currency, method, provider, provider_reference, status, notes, created_at, confirmed_at, job_id, order_id, stores(name), orders(reference), delivery_jobs(reference)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (tab !== "all") query = query.eq("status", tab as TransactionStatus);
  const { data: txs, count } = await query;

  return (
    <PageContainer>
      <PageHeader title={t("Paiements")} description={t("Historique des transactions enregistrées sur la plateforme.")} />
      <Notice tone="neutral" className="mb-5">
        {t("Toutes les transactions des commandes : paiements en ligne MeSomb (confirmés automatiquement) et paiements enregistrés par les boutiques (à la livraison ou manuels). Les versements aux vendeurs et les litiges sont dans Argent en ligne.")}
      </Notice>
      <Panel>
        <div className="border-b border-line px-5 pt-2">
          <FilterTabs
            active={tab}
            items={[
              { key: "pending", label: t("À confirmer"), href: "/admin/payments?tab=pending" },
              { key: "confirmed", label: t("Confirmées"), href: "/admin/payments?tab=confirmed" },
              { key: "failed", label: t("Rejetées"), href: "/admin/payments?tab=failed" },
              { key: "all", label: t("Toutes"), href: "/admin/payments?tab=all" },
            ]}
          />
        </div>
        {!txs?.length ? (
          <EmptyState title={t("Aucune transaction")} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <TH>{t("Date")}</TH>
                    <TH>{t("Objet")}</TH>
                    <TH>{t("Moyen")}</TH>
                    <TH align="right">{t("Montant")}</TH>
                    <TH>{t("Statut")}</TH>
                    <TH align="right" />
                  </tr>
                </THead>
                <tbody>
                  {txs.map((tx) => (
                    <TR key={tx.id}>
                      <TD className="text-ink-3">{f.dateTime(tx.created_at)}</TD>
                      <TD>
                        {tx.orders?.reference ? <p>{t("Commande {ref}", { ref: tx.orders.reference })}</p> : null}
                        {tx.job_id ? (
                          <Link href={`/admin/deliveries/${tx.job_id}`} className="font-mono text-xs text-accent hover:underline">
                            {tx.delivery_jobs?.reference}
                          </Link>
                        ) : null}
                        <p className="text-xs text-ink-3">{tx.stores?.name ?? "—"}</p>
                        {tx.notes ? <p className="text-xs text-ink-3">{t(tx.notes)}</p> : null}
                      </TD>
                      <TD>
                        {t(PAYMENT_METHOD[tx.method])}
                        {tx.provider_reference ? <p className="text-xs text-ink-3">{t("réf. {ref}", { ref: tx.provider_reference })}</p> : null}
                      </TD>
                      <TD align="right" className="font-medium">
                        {f.money(tx.amount, tx.currency)}
                      </TD>
                      <TD>
                        <StatusBadge map={TRANSACTION_STATUS} value={tx.status} />
                      </TD>
                      <TD align="right">{tx.status === "pending" ? <TransactionActions id={tx.id} /> : null}</TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
            <Pagination page={page} pageSize={PAGE} total={count ?? 0} makeHref={(n) => `/admin/payments?tab=${tab}&page=${n}`} />
          </>
        )}
      </Panel>
    </PageContainer>
  );
}
