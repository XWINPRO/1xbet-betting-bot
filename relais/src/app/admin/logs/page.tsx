import { getI18n } from "@/i18n/server";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { msg } from "@/i18n/msg";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { pageNumber } from "@/lib/search";
import { param } from "@/lib/utils";
import { EmptyState, PageContainer, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Journal d'activité") };
}
const PAGE = 50;

const ACTIONS: Record<string, string> = {
  "store.created": msg("Boutique créée"),
  "order.created": msg("Commande créée"),
  "delivery.created": msg("Course créée"),
  "delivery.assigned": msg("Course attribuée"),
  "delivery.cancelled": msg("Course annulée"),
  "courier.added": msg("Livreur ajouté"),
  "courier.updated": msg("Livreur modifié"),
  "courier.suspended": msg("Accès livreur suspendu"),
  "courier.reactivated": msg("Accès livreur réactivé"),
  "staff.invited": msg("Employé invité"),
  "staff.permissions_updated": msg("Permissions modifiées"),
  "staff.removed": msg("Employé retiré"),
  "invitation.accepted": msg("Invitation acceptée"),
  "payment.recorded": msg("Paiement enregistré"),
  "payment.confirmed": msg("Paiement confirmé"),
  "payment.failed": msg("Paiement rejeté"),
  "admin.setting_updated": msg("Paramètre modifié"),
  "admin.user_suspended": msg("Utilisateur suspendu"),
  "admin.user_reactivated": msg("Utilisateur réactivé"),
  "admin.store_suspended": msg("Boutique suspendue"),
  "admin.store_active": msg("Boutique réactivée"),
  "admin.granted": msg("Droits admin accordés"),
  "admin.revoked": msg("Droits admin retirés"),
  "admin.courier_suspended": msg("Livreur suspendu"),
  "admin.courier_reactivated": msg("Livreur réactivé"),
  "subscription.requested": msg("Abonnement demandé"),
  "subscription.cancelled": msg("Demande d'abonnement annulée"),
  "admin.subscription_approved": msg("Abonnement activé"),
  "admin.subscription_rejected": msg("Demande d'abonnement refusée"),
  "admin.subscription_granted": msg("Abonnement offert"),
  "admin.subscription_ended": msg("Abonnement arrêté"),
  "admin.plan_updated": msg("Plan modifié"),
};

export default async function AdminLogsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { t, tn, f } = await getI18n();
  const sp = await searchParams;
  const page = pageNumber(param(sp.page));
  const supabase = await createSupabaseServerClient();
  const { data: logs, count } = await supabase
    .from("activity_logs")
    .select("id, action, entity_type, entity_id, metadata, created_at, actor_id, profiles(full_name, email), stores(name)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);

  return (
    <PageContainer>
      <PageHeader title={t("Journal d'activité")} description={t("Actions sensibles effectuées sur la plateforme.")} />
      <Panel>
        {!logs?.length ? (
          <EmptyState title={t("Aucune activité enregistrée")} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <TH>{t("Date")}</TH>
                    <TH>{t("Action")}</TH>
                    <TH>{t("Auteur")}</TH>
                    <TH className="hidden md:table-cell">{t("Contexte")}</TH>
                  </tr>
                </THead>
                <tbody>
                  {logs.map((l) => (
                    <TR key={l.id}>
                      <TD className="whitespace-nowrap text-ink-3">{f.dateTime(l.created_at)}</TD>
                      <TD>{ACTIONS[l.action] ? t(ACTIONS[l.action]) : l.action}</TD>
                      <TD>{l.profiles?.full_name || l.profiles?.email || <span className="text-ink-4">{t("Visiteur / système")}</span>}</TD>
                      <TD className="hidden max-w-[360px] truncate font-mono text-xs text-ink-3 md:table-cell">
                        {l.stores?.name ? `${l.stores.name} · ` : ""}
                        {Object.entries((l.metadata as Record<string, unknown>) ?? {})
                          .filter(([, v]) => v !== null && v !== "")
                          .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
                          .join(" ")}
                      </TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
            <Pagination page={page} pageSize={PAGE} total={count ?? 0} makeHref={(n) => `/admin/logs?page=${n}`} />
          </>
        )}
      </Panel>
    </PageContainer>
  );
}
