import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PERIODS, resolvePeriod } from "@/lib/period";
import { param } from "@/lib/utils";
import { PageContainer, PageHeader, Stat, StatStrip, Notice } from "@/components/ui/page";
import { Panel, PanelHeader, PanelBody } from "@/components/ui/panel";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { BarChart } from "@/components/charts/bar-chart";
import { buttonVariants } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";

type Overview = {
  stores_total: number;
  stores_published: number;
  stores_suspended: number;
  users_total: number;
  users_suspended: number;
  couriers_total: number;
  couriers_linked: number;
  paid_stores: number;
  mrr: number;
  pending_subscriptions: number;
  subscription_revenue: number;
  orders_count: number;
  gmv: number;
  active_jobs: number;
  delivered_count: number;
  failed_count: number;
  open_claims: number;
  pending_transactions: number;
};

export default async function AdminOverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { t, tn, f } = await getI18n();
  const sp = await searchParams;
  const period = resolvePeriod(param(sp.period) ?? "30d");
  const supabase = await createSupabaseServerClient();
  const [{ data: o }, { data: series }] = await Promise.all([
    supabase.rpc("admin_overview_stats", { p_from: period.from.toISOString(), p_to: period.to.toISOString() }),
    supabase.rpc("admin_daily_series", { p_from: period.fromDate, p_to: period.toDate }),
  ]);
  const s = o as unknown as Overview;
  const days = (series ?? []).map((d) => ({ key: d.bucket_day, label: f.shortDate(`${d.bucket_day}T12:00:00Z`), fullLabel: f.date(`${d.bucket_day}T12:00:00Z`), d }));
  const hasActivity = days.some(({ d }) => d.orders_count || d.new_stores || d.delivered_count || d.failed_count);
  const alerts = [
    s.pending_subscriptions
      ? { href: "/admin/subscriptions", text: tn(s.pending_subscriptions, "{n} demande d'abonnement à vérifier", "{n} demandes d'abonnement à vérifier") }
      : null,
    s.open_claims ? { href: "/admin/claims", text: tn(s.open_claims, "{n} réclamation ouverte", "{n} réclamations ouvertes") } : null,
    s.pending_transactions ? { href: "/admin/payments", text: tn(s.pending_transactions, "{n} paiement à confirmer", "{n} paiements à confirmer") } : null,
  ].filter(Boolean) as { href: string; text: string }[];

  return (
    <PageContainer>
      <PageHeader
        title={t("Vue globale")}
        description={t("Activité de la plateforme — {period}", { period: t(period.label) })}
        actions={
          <FilterTabs
            className="rounded-md border border-line bg-surface px-1"
            active={period.key}
            items={PERIODS.map((p) => ({ key: p.key, label: t(p.label), href: `/admin?period=${p.key}` }))}
          />
        }
      />
      {alerts.length ? (
        <div className="mb-6 flex flex-col gap-2">
          {alerts.map((a) => (
            <Notice
              key={a.href}
              tone="warning"
              action={
                <Link href={a.href} className={buttonVariants({ size: "sm", variant: "secondary" })}>
                  {t("Traiter")} <ArrowRight />
                </Link>
              }
            >
              {a.text}
            </Notice>
          ))}
        </div>
      ) : null}
      <StatStrip className="mb-4">
        <Stat label={t("Abonnements payants")} value={f.number(s.paid_stores)} hint={t("sur {n} boutiques", { n: s.stores_total })} href="/admin/subscriptions" />
        <Stat label={t("Revenu mensuel récurrent")} value={f.money(s.mrr, "XAF")} hint={t("plans actifs aujourd'hui")} />
        <Stat label={t("Abonnements encaissés")} value={f.money(s.subscription_revenue, "XAF")} hint={t("sur la période")} />
        <Stat label={t("Demandes à vérifier")} value={f.number(s.pending_subscriptions)} tone={s.pending_subscriptions ? "warning" : "default"} href="/admin/subscriptions" />
      </StatStrip>
      <StatStrip className="mb-4">
        <Stat label={t("Volume livré (boutiques)")} value={f.money(s.gmv, "XAF")} />
        <Stat label={t("Commandes")} value={f.number(s.orders_count)} href="/admin/orders" />
        <Stat label={t("Courses actives")} value={f.number(s.active_jobs)} tone="accent" href="/admin/deliveries" />
        <Stat label={t("Livrées / échecs")} value={`${f.number(s.delivered_count)} / ${f.number(s.failed_count)}`} />
      </StatStrip>
      <StatStrip className="mb-6">
        <Stat
          label={t("Boutiques")}
          value={f.number(s.stores_total)}
          hint={t("{p} publiées · {s} suspendues", { p: s.stores_published, s: s.stores_suspended })}
          href="/admin/stores"
        />
        <Stat label={t("Utilisateurs")} value={f.number(s.users_total)} hint={t("{n} suspendus", { n: s.users_suspended })} href="/admin/users" />
        <Stat label={t("Livreurs")} value={f.number(s.couriers_total)} hint={t("{n} accès activés", { n: s.couriers_linked })} href="/admin/couriers" />
      </StatStrip>
      <Panel>
        <PanelHeader title={t("Activité quotidienne")} description={t("Commandes et nouvelles boutiques par jour")} />
        <PanelBody>
          {hasActivity ? (
            <BarChart
              title={t("Commandes et nouvelles boutiques par jour")}
              data={days.map(({ key, label, fullLabel, d }) => ({ key, label, fullLabel, values: { orders: d.orders_count, stores: d.new_stores } }))}
              series={[
                { key: "orders", label: t("Commandes"), color: "#2563EB" },
                { key: "stores", label: t("Nouvelles boutiques"), color: "#D97706" },
              ]}
            />
          ) : (
            <p className="py-8 text-center text-[13px] text-ink-3">{t("Aucune activité sur la période.")}</p>
          )}
        </PanelBody>
      </Panel>
    </PageContainer>
  );
}
