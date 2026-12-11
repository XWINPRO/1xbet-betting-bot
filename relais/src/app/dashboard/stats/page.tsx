import { getI18n } from "@/i18n/server";
import type { Metadata } from "next";
import { requireStorePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStoreStats } from "@/lib/data/dashboard";
import { resolvePeriod } from "@/lib/period";

import { ORDER_SOURCE, PAYMENT_METHOD } from "@/lib/status";
import { param } from "@/lib/utils";
import { EmptyState, PageContainer, PageHeader, Stat, StatStrip } from "@/components/ui/page";
import { Panel, PanelHeader, PanelBody } from "@/components/ui/panel";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { BarChart, BarList } from "@/components/charts/bar-chart";
import type { OrderSource, PaymentMethod } from "@/types/domain";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Statistiques") };
}

import { msg } from "@/i18n/msg";

const PERIOD_OPTIONS = [
  { key: "7d", label: msg("7 jours") },
  { key: "30d", label: msg("30 jours") },
  { key: "90d", label: msg("90 jours") },
];

export default async function StatsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ctx = await requireStorePermission("stats.view");
  const { t, f } = await getI18n();
  const supabase = await createSupabaseServerClient();
  const requested = param(sp.period);
  const period = resolvePeriod(requested === "today" ? "7d" : requested ?? "30d");
  const currency = ctx.store.currency;

  const [stats, series, top, perf, orders, txs] = await Promise.all([
    getStoreStats(supabase, ctx.storeId, period.from, period.to),
    supabase.rpc("store_daily_series", { p_store_id: ctx.storeId, p_from: period.fromDate, p_to: period.toDate }),
    supabase.rpc("store_top_products", { p_store_id: ctx.storeId, p_from: period.from.toISOString(), p_to: period.to.toISOString(), p_limit: 8 }),
    supabase.rpc("store_courier_performance", { p_store_id: ctx.storeId, p_from: period.from.toISOString(), p_to: period.to.toISOString() }),
    supabase.from("orders").select("source, status").eq("store_id", ctx.storeId).gte("created_at", period.from.toISOString()).lt("created_at", period.to.toISOString()),
    supabase.from("transactions").select("method, amount").eq("store_id", ctx.storeId).eq("status", "confirmed").gte("confirmed_at", period.from.toISOString()).lt("confirmed_at", period.to.toISOString()),
  ]);

  const days = (series.data ?? []).map((d) => ({
    key: d.bucket_day,
    label: f.shortDate(`${d.bucket_day}T12:00:00Z`),
    fullLabel: f.date(`${d.bucket_day}T12:00:00Z`),
    orders: d.orders_count,
    revenue: Number(d.revenue_amount),
    delivered: d.delivered_count,
    failed: d.failed_count,
  }));
  const hasActivity = days.some((d) => d.orders || d.revenue || d.delivered || d.failed);
  const bySource = Object.entries(
    (orders.data ?? []).reduce<Record<string, number>>((acc, o) => ((acc[o.source] = (acc[o.source] ?? 0) + 1), acc), {}),
  )
    .map(([k, v]) => ({ label: ORDER_SOURCE[k as OrderSource] ? t(ORDER_SOURCE[k as OrderSource]) : k, value: v }))
    .sort((a, b) => b.value - a.value);
  const byMethod = Object.entries(
    (txs.data ?? []).reduce<Record<string, number>>((acc, tx) => ((acc[tx.method] = (acc[tx.method] ?? 0) + Number(tx.amount)), acc), {}),
  )
    .map(([k, v]) => ({ label: PAYMENT_METHOD[k as PaymentMethod] ? t(PAYMENT_METHOD[k as PaymentMethod]) : k, value: v }))
    .sort((a, b) => b.value - a.value);
  const finished = stats.delivered_count + stats.failed_count;
  const successRate = finished ? Math.round((stats.delivered_count / finished) * 100) : null;

  return (
    <PageContainer>
      <PageHeader
        title={t("Statistiques")}
        description={t("Ventes et livraisons — {period}, calculées à partir de vos données.", { period: t(period.label) })}
        actions={
          <FilterTabs
            className="rounded-md border border-line bg-surface px-1"
            active={period.key}
            items={PERIOD_OPTIONS.map((p) => ({ key: p.key, label: t(p.label), href: `/dashboard/stats?period=${p.key}` }))}
          />
        }
      />
      <StatStrip className="mb-6">
        <Stat label={t("Chiffre d'affaires livré")} value={f.money(stats.revenue, currency)} />
        <Stat label={t("Encaissé (confirmé)")} value={f.money(stats.collected, currency)} hint={stats.pending_cash ? t("{amount} à confirmer", { amount: f.money(stats.pending_cash, currency) }) : undefined} />
        <Stat label={t("Commandes")} value={f.number(stats.orders_count)} />
        <Stat label={t("Panier moyen")} value={stats.avg_order_value !== null ? f.money(stats.avg_order_value, currency) : "—"} />
        <Stat label={t("Taux de réussite")} value={successRate !== null ? `${successRate} %` : "—"} hint={t("{d} livrées · {f} échecs", { d: stats.delivered_count, f: stats.failed_count })} />
      </StatStrip>

      {!hasActivity ? (
        <Panel>
          <EmptyState title={t("Aucune activité sur la période")} description={t("Les graphiques s'afficheront dès les premières commandes et livraisons. Aucune donnée n'est simulée.")} />
        </Panel>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader title={t("Commandes par jour")} description={t("Date de création")} />
            <PanelBody>
              <BarChart title={t("Commandes par jour")} data={days.map((d) => ({ key: d.key, label: d.label, fullLabel: d.fullLabel, values: { orders: d.orders } }))} series={[{ key: "orders", label: t("Commandes"), color: "#2563EB" }]} />
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title={t("Chiffre d'affaires livré par jour")} description={t("Date de livraison")} />
            <PanelBody>
              <BarChart
                title={t("Chiffre d'affaires livré par jour")}
                data={days.map((d) => ({ key: d.key, label: d.label, fullLabel: d.fullLabel, values: { revenue: d.revenue } }))}
                series={[{ key: "revenue", label: t("Chiffre d'affaires"), color: "#2563EB" }]}
                format={{ kind: "money", currency }}
              />
            </PanelBody>
          </Panel>
          <Panel className="lg:col-span-2">
            <PanelHeader title={t("Livraisons terminées par jour")} />
            <PanelBody>
              <BarChart
                title={t("Livraisons réussies et échouées par jour")}
                height={200}
                data={days.map((d) => ({ key: d.key, label: d.label, fullLabel: d.fullLabel, values: { delivered: d.delivered, failed: d.failed } }))}
                series={[
                  { key: "delivered", label: t("Livrées"), color: "#15803D" },
                  { key: "failed", label: t("Échecs"), color: "#DC2626" },
                ]}
              />
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title={t("Origine des commandes")} />
            <PanelBody>{bySource.length ? <BarList items={bySource} /> : <p className="text-[13px] text-ink-3">{t("Aucune commande.")}</p>}</PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title={t("Encaissements confirmés par moyen")} />
            <PanelBody>{byMethod.length ? <BarList items={byMethod} format={{ kind: "money", currency }} /> : <p className="text-[13px] text-ink-3">{t("Aucun encaissement confirmé.")}</p>}</PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title={t("Produits les plus vendus")} />
            {top.data?.length ? (
              <TableWrap>
                <Table>
                  <THead>
                    <tr>
                      <TH>{t("Produit")}</TH>
                      <TH align="right">{t("Quantité")}</TH>
                      <TH align="right">{t("Montant")}</TH>
                    </tr>
                  </THead>
                  <tbody>
                    {top.data.map((p) => (
                      <TR key={p.product_name}>
                        <TD className="max-w-[220px] truncate">{p.product_name}</TD>
                        <TD align="right">{p.quantity_sold}</TD>
                        <TD align="right">{f.money(p.revenue_amount, currency)}</TD>
                      </TR>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            ) : (
              <p className="px-5 py-4 text-[13px] text-ink-3">{t("Aucune vente.")}</p>
            )}
          </Panel>
          <Panel>
            <PanelHeader title={t("Performance des livreurs")} description={t("Durée moyenne : acceptation → livraison")} />
            {perf.data?.length ? (
              <TableWrap>
                <Table>
                  <THead>
                    <tr>
                      <TH>{t("Livreur")}</TH>
                      <TH align="right">{t("Livrées")}</TH>
                      <TH align="right">{t("Échecs")}</TH>
                      <TH align="right">{t("Durée moy.")}</TH>
                    </tr>
                  </THead>
                  <tbody>
                    {perf.data.map((c) => (
                      <TR key={c.courier_id}>
                        <TD>{c.courier_name}</TD>
                        <TD align="right">{c.delivered_count}</TD>
                        <TD align="right">{c.failed_count}</TD>
                        <TD align="right">{c.avg_delivery_minutes !== null ? `${c.avg_delivery_minutes} min` : "—"}</TD>
                      </TR>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            ) : (
              <p className="px-5 py-4 text-[13px] text-ink-3">{t("Aucune course terminée.")}</p>
            )}
          </Panel>
        </div>
      )}
    </PageContainer>
  );
}
