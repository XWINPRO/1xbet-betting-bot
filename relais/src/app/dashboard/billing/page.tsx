import type { Metadata } from "next";
import { requireStoreOwner } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStorePlan } from "@/lib/data/plan";
import { getPublicPlans } from "@/lib/data/plans";
import { PLAN_META, SUBSCRIPTION_STATUS, TRACKING_LEVEL } from "@/lib/status";
import { PageContainer, PageHeader, Notice, EmptyState } from "@/components/ui/page";
import { Panel, PanelHeader, DescriptionList } from "@/components/ui/panel";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { PlanCard } from "@/components/billing/plan-card";
import { getI18n } from "@/i18n/server";
import type { PaymentDetails } from "@/types/domain";
import { onlinePaymentsEnabled } from "@/lib/server-env";
import { CancelRequestButton, OnlineSubscribeButton, SubscribeButton } from "./subscribe";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Abonnement") };
}

export default async function BillingPage() {
  const ctx = await requireStoreOwner();
  const { t, f } = await getI18n();
  const supabase = await createSupabaseServerClient();
  const [plan, plans, { data: payment }, { data: history }] = await Promise.all([
    getStorePlan(ctx.storeId),
    getPublicPlans(),
    supabase.rpc("billing_payment_details"),
    supabase
      .from("store_subscriptions")
      .select("id, reference, plan_code, months, amount, currency, status, payment_method, payment_reference, starts_at, ends_at, admin_note, created_at, provider")
      .eq("store_id", ctx.storeId)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  const details = (payment ?? { payee_name: null, orange_money: null, mtn_momo: null }) as PaymentDetails;
  const online = onlinePaymentsEnabled;
  const paymentReady = online || Boolean(details.orange_money || details.mtn_momo);
  const current = plans.find((p) => p.code === plan.code);
  const currentRank = current?.sort_order ?? 0;
  const pending = (history ?? []).find((s) => s.status === "pending");
  const now = Date.now();

  return (
    <PageContainer>
      <PageHeader title={t("Abonnement")} description={t("Votre plan fixe le nombre de livreurs, d'employés et le niveau de suivi des livraisons.")} />

      <Panel className="mb-6">
        <PanelHeader
          title={t("Plan actuel : {plan}", { plan: t(PLAN_META[plan.code]?.name ?? plan.code) })}
          description={
            plan.code === "free"
              ? t("Plan gratuit, sans date de fin.")
              : plan.ends_at
                ? t("Actif jusqu'au {date}.", { date: f.date(plan.ends_at) })
                : undefined
          }
        />
        <div className="px-5 py-2">
          <DescriptionList
            items={[
              { label: t("Livreurs"), value: t("{used} / {max}", { used: plan.couriers_used, max: plan.max_couriers }) },
              { label: t("Employés et invitations"), value: t("{used} / {max}", { used: plan.staff_used, max: plan.max_staff }) },
              { label: t("Suivi des livraisons"), value: t(TRACKING_LEVEL[plan.tracking]) },
            ]}
          />
        </div>
      </Panel>

      {pending ? (
        <Notice
          tone="warning"
          className="mb-6"
          title={t("Demande {ref} en cours de vérification", { ref: pending.reference })}
          action={<CancelRequestButton id={pending.id} />}
        >
          {pending.provider === "mesomb"
            ? t("Plan {plan} · {months} mois · {amount}. Paiement en ligne en attente de validation sur votre téléphone : le plan s'active dès qu'il est confirmé.", {
                plan: t(PLAN_META[pending.plan_code]?.name ?? pending.plan_code),
                months: pending.months,
                amount: f.money(pending.amount, pending.currency),
              })
            : t("Plan {plan} · {months} mois · {amount}. L'administration vérifie la réception du paiement puis active votre plan.", {
                plan: t(PLAN_META[pending.plan_code]?.name ?? pending.plan_code),
                months: pending.months,
                amount: f.money(pending.amount, pending.currency),
              })}
        </Notice>
      ) : null}

      {!paymentReady ? (
        <Notice tone="neutral" className="mb-6" title={t("Paiement des abonnements bientôt disponible")}>
          {t("Les numéros de paiement mobile money ne sont pas encore configurés par l'administration de la plateforme.")}
        </Notice>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {plans.map((p) => {
          const isCurrent = p.code === plan.code;
          const paid = Number(p.price_monthly) > 0;
          return (
            <PlanCard
              key={p.code}
              plan={p}
              current={isCurrent}
              highlight={p.code === "pro" && !isCurrent}
              action={
                paid && online ? (
                  <OnlineSubscribeButton
                    plan={{ code: p.code, price_monthly: Number(p.price_monthly), currency: p.currency }}
                    disabled={Boolean(pending) && pending?.provider !== "mesomb"}
                    variant={isCurrent || p.sort_order < currentRank ? "secondary" : "primary"}
                    label={isCurrent ? t("Renouveler") : p.sort_order > currentRank ? t("Passer à ce plan") : t("Choisir ce plan")}
                  />
                ) : paid ? (
                  <SubscribeButton
                    plan={{ code: p.code, price_monthly: Number(p.price_monthly), currency: p.currency }}
                    payment={details}
                    disabled={!paymentReady || Boolean(pending)}
                    variant={isCurrent || p.sort_order < currentRank ? "secondary" : "primary"}
                    label={isCurrent ? t("Renouveler") : p.sort_order > currentRank ? t("Passer à ce plan") : t("Choisir ce plan")}
                  />
                ) : null
              }
              footnote={!paid ? t("Plan appliqué automatiquement quand aucun abonnement n'est actif.") : null}
            />
          );
        })}
      </div>

      <Panel className="mt-6">
        <PanelHeader title={t("Historique des abonnements")} />
        {!history?.length ? (
          <EmptyState compact title={t("Aucune demande pour l'instant")} />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>{t("Référence")}</TH>
                  <TH>{t("Plan")}</TH>
                  <TH>{t("Statut")}</TH>
                  <TH className="hidden md:table-cell">{t("Période")}</TH>
                  <TH align="right">{t("Montant")}</TH>
                </tr>
              </THead>
              <tbody>
                {history.map((s) => {
                  const expired = s.status === "active" && s.ends_at !== null && new Date(s.ends_at).getTime() <= now;
                  return (
                    <TR key={s.id}>
                      <TD>
                        <span className="font-mono text-[12.5px]">{s.reference}</span>
                        <div className="text-xs text-ink-3">{f.date(s.created_at)}</div>
                      </TD>
                      <TD>
                        {t(PLAN_META[s.plan_code]?.name ?? s.plan_code)}
                        <div className="text-xs text-ink-3">{s.months === 1 ? t("1 mois") : t("{n} mois", { n: s.months })}</div>
                      </TD>
                      <TD>
                        <StatusBadge map={SUBSCRIPTION_STATUS} value={expired ? "expired" : s.status} />
                        {s.admin_note ? <div className="mt-0.5 max-w-[220px] text-xs text-ink-3">{s.admin_note}</div> : null}
                      </TD>
                      <TD className="hidden text-ink-3 md:table-cell">{s.starts_at && s.ends_at ? `${f.date(s.starts_at)} → ${f.date(s.ends_at)}` : "—"}</TD>
                      <TD align="right">{Number(s.amount) > 0 ? f.money(s.amount, s.currency) : t("Offert")}</TD>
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
