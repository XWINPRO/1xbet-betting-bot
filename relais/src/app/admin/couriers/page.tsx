import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { setCourierSuspensionAction } from "@/lib/actions/admin";
import { COURIER_ACCOUNT, COURIER_STATUS, VEHICLES } from "@/lib/status";
import { formatPhone } from "@/lib/phone";
import { param } from "@/lib/utils";
import { EmptyState, PageContainer, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { SearchInput } from "@/components/ui/client-helpers";
import { getI18n } from "@/i18n/server";
import type { AdminBoardCourier, EffectiveCourierStatus } from "@/types/domain";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Livreurs") };
}

/** Tous les livreurs sont parrainés par une boutique ; l'admin peut suspendre un compte. */
export default async function AdminCouriersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { t, tn, f } = await getI18n();
  const sp = await searchParams;
  const tab = param(sp.tab) ?? "all";
  const q = (param(sp.q) ?? "").trim().toLowerCase();
  const supabase = await createSupabaseServerClient();
  const { data: board } = await supabase.rpc("admin_courier_board");
  const all = (board ?? []) as AdminBoardCourier[];
  const list = all
    .filter((c) => (tab === "suspended" ? c.account_status === "suspended" : tab === "pending" ? !c.linked : true))
    .filter((c) => !q || `${c.full_name} ${c.phone} ${c.store_names ?? ""}`.toLowerCase().includes(q));

  return (
    <PageContainer size="wide">
      <PageHeader title={t("Livreurs")} description={t("Livreurs parrainés par les boutiques. Vous pouvez suspendre un compte en cas d'abus.")} />
      <Panel>
        <div className="flex flex-col gap-3 border-b border-line px-5 pt-2 lg:flex-row lg:items-end lg:justify-between">
          <FilterTabs
            active={tab}
            items={[
              { key: "all", label: t("Tous"), href: "/admin/couriers", count: all.length },
              { key: "pending", label: t("Invitation non activée"), href: "/admin/couriers?tab=pending" },
              { key: "suspended", label: t("Suspendus"), href: "/admin/couriers?tab=suspended" },
            ]}
          />
          <div className="pb-2.5">
            <SearchInput placeholder={t("Nom, téléphone, boutique")} />
          </div>
        </div>
        {!list.length ? (
          <EmptyState title={t("Aucun livreur")} />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <TH>{t("Livreur")}</TH>
                  <TH>{t("Boutiques")}</TH>
                  <TH>{t("Compte")}</TH>
                  <TH>{t("Disponibilité")}</TH>
                  <TH className="hidden lg:table-cell">{t("Activité")}</TH>
                  <TH align="right">{t("Actions")}</TH>
                </tr>
              </THead>
              <tbody>
                {list.map((c) => (
                  <TR key={c.courier_id}>
                    <TD>
                      <span className="font-medium">{c.full_name}</span>
                      <div className="text-xs text-ink-3 tabular">
                        {formatPhone(c.phone)}
                        {c.vehicle_type ? ` · ${VEHICLES[c.vehicle_type] ? t(VEHICLES[c.vehicle_type]) : c.vehicle_type}` : ""}
                      </div>
                    </TD>
                    <TD className="max-w-[240px] truncate text-[13px]">{c.store_names ?? "—"}</TD>
                    <TD>
                      <StatusBadge map={COURIER_ACCOUNT} value={c.account_status} />
                    </TD>
                    <TD>
                      <StatusBadge map={COURIER_STATUS} value={c.effective_status as EffectiveCourierStatus} />
                    </TD>
                    <TD className="hidden text-[13px] text-ink-3 lg:table-cell">
                      {tn(c.delivered_total, "{n} livraison", "{n} livraisons")}
                      <div className="text-xs">{c.last_seen_at ? t("Vu {when}", { when: f.relative(c.last_seen_at) }) : t("Jamais connecté")}</div>
                    </TD>
                    <TD align="right">
                      {c.account_status === "suspended" ? (
                        <ConfirmAction
                          label={t("Réactiver")}
                          title={t("Réactiver {name}", { name: c.full_name })}
                          confirmLabel={t("Réactiver")}
                          reason="optional"
                          action={setCourierSuspensionAction.bind(null, c.courier_id, false)}
                        />
                      ) : (
                        <ConfirmAction
                          label={t("Suspendre")}
                          variant="danger-ghost"
                          title={t("Suspendre {name}", { name: c.full_name })}
                          description={t("Le livreur ne reçoit plus de courses. Les propositions en attente lui sont retirées.")}
                          confirmLabel={t("Suspendre")}
                          reason="required"
                          action={setCourierSuspensionAction.bind(null, c.courier_id, true)}
                        />
                      )}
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
