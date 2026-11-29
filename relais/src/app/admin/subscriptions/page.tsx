import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PAYMENT_METHOD, PLAN_META, SUBSCRIPTION_STATUS } from "@/lib/status";
import { formatPhone } from "@/lib/phone";
import { param } from "@/lib/utils";
import { EmptyState, Notice, PageContainer, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { msg } from "@/i18n/msg";
import { getI18n } from "@/i18n/server";
import { EndSubscription, GrantSubscription, ReviewSubscription } from "./review";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Abonnements") };
}

const TABS = [
  { key: "pending", label: msg("À vérifier") },
  { key: "active", label: msg("Actifs") },
  { key: "all", label: msg("Tous") },
] as const;

export default async function AdminSubscriptionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { t, f } = await getI18n();
  const sp = await searchParams;
  const tab = TABS.find((x) => x.key === param(sp.tab)) ?? TABS[0];
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("store_subscriptions")
    .select("id, reference, store_id, plan_code, months, amount, currency, status, payment_method, payer_phone, payment_reference, note, admin_note, starts_at, ends_at, created_at, stores(name, slug)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (tab.key === "pending") query = query.eq("status", "pending");
  if (tab.key === "active") query = query.eq("status", "active").gt("ends_at", new Date().toISOString());
  const [{ data: rows }, { data: stores }, { data: plans }, { data: billing }] = await Promise.all([
    query,
    supabase.from("stores").select("id, name").order("name").limit(1000),
    supabase.from("plans").select("code, price_monthly").order("sort_order"),
    supabase.rpc("billing_payment_details"),
  ]);
  const details = billing as { orange_money: string | null; mtn_momo: string | null } | null;
  const now = Date.now();

  return (
    <PageContainer size="wide">
      <PageHeader
        title={t("Demandes et abonnements")}
        description={t("Vérifiez sur votre téléphone que le paiement mobile money est bien arrivé avant d'activer un plan.")}
        actions={<GrantSubscription stores={stores ?? []} plans={(plans ?? []).filter((p) => Number(p.price_monthly) > 0).map((p) => p.code)} />}
      />
      {!details?.orange_money && !details?.mtn_momo ? (
        <Notice
          tone="warning"
          className="mb-5"
          title={t("Numéros de paiement non configurés")}
          action={
            <Link href="/admin/settings" className="text-[13px] font-medium underline">
              {t("Paramètres")}
            </Link>
          }
        >
          {t("Les commerçants ne peuvent pas payer tant que vos numéros Orange Money ou MTN MoMo ne sont pas renseignés.")}
        </Notice>
      ) : null}
      <Panel>
        <div className="border-b border-line px-5 pt-2">
          <FilterTabs active={tab.key} items={TABS.map((x) => ({ key: x.key, label: t(x.label), href: `/admin/subscriptions?tab=${x.key}` }))} />
        </div>
        {!rows?.length ? (
          <EmptyState compact title={tab.key === "pending" ? t("Aucune demande à vérifier") : t("Aucun abonnement")} />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>{t("Demande")}</TH>
                  <TH>{t("Boutique")}</TH>
                  <TH>{t("Plan")}</TH>
                  <TH>{t("Paiement déclaré")}</TH>
                  <TH>{t("Statut")}</TH>
                  <TH align="right">{t("Actions")}</TH>
                </tr>
              </THead>
              <tbody>
                {rows.map((s) => {
                  const expired = s.status === "active" && s.ends_at !== null && new Date(s.ends_at).getTime() <= now;
                  const planName = t(PLAN_META[s.plan_code]?.name ?? s.plan_code);
                  return (
                    <TR key={s.id}>
                      <TD>
                        <span className="font-mono text-[12.5px]">{s.reference}</span>
                        <div className="text-xs text-ink-3">{f.dateTime(s.created_at)}</div>
                      </TD>
                      <TD>
                        <span className="font-medium">{s.stores?.name ?? "—"}</span>
                        {s.note ? <div className="max-w-[220px] text-xs text-ink-3">« {s.note} »</div> : null}
                      </TD>
                      <TD>
                        {planName}
                        <div className="text-xs text-ink-3">
                          {s.months === 1 ? t("1 mois") : t("{n} mois", { n: s.months })} · {Number(s.amount) > 0 ? f.money(s.amount, s.currency) : t("Offert")}
                        </div>
                      </TD>
                      <TD className="text-[13px]">
                        {s.payment_method ? (
                          <>
                            {t(PAYMENT_METHOD[s.payment_method])}
                            <div className="text-xs text-ink-3 tabular">
                              {s.payer_phone ? formatPhone(s.payer_phone) : "—"} · {t("réf. {ref}", { ref: s.payment_reference ?? "—" })}
                            </div>
                          </>
                        ) : (
                          <span className="text-ink-3">{t("Activation manuelle")}</span>
                        )}
                      </TD>
                      <TD>
                        <StatusBadge map={SUBSCRIPTION_STATUS} value={expired ? "expired" : s.status} />
                        {s.starts_at && s.ends_at ? (
                          <div className="mt-0.5 text-xs text-ink-3">
                            {f.date(s.starts_at)} → {f.date(s.ends_at)}
                          </div>
                        ) : null}
                        {s.admin_note ? <div className="max-w-[220px] text-xs text-ink-3">{s.admin_note}</div> : null}
                      </TD>
                      <TD align="right">
                        {s.status === "pending" ? (
                          <ReviewSubscription
                            id={s.id}
                            summary={`${s.stores?.name ?? ""} · ${planName} · ${f.money(s.amount, s.currency)} · ${t("réf. {ref}", { ref: s.payment_reference ?? "—" })}`}
                          />
                        ) : s.status === "active" && !expired ? (
                          <EndSubscription id={s.id} />
                        ) : null}
                      </TD>
                    </TR>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>
    </PageContainer>
  );
}
