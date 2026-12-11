import { getI18n } from "@/i18n/server";
import { PLAN_META } from "@/lib/status";
import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { setStoreOnlinePaymentsAction, setStoreStatusAction } from "@/lib/actions/admin";
import { formatPhone } from "@/lib/phone";
import { pageNumber, sanitizeSearch } from "@/lib/search";
import { param } from "@/lib/utils";
import { EmptyState, PageContainer, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/ui/client-helpers";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { ConfirmAction } from "@/components/admin/confirm-action";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Boutiques") };
}
const PAGE = 30;

export default async function AdminStoresPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { t, tn, f } = await getI18n();
  const sp = await searchParams;
  const q = sanitizeSearch(param(sp.q));
  const page = pageNumber(param(sp.page));
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("stores")
    .select("id, name, slug, city, phone, is_published, status, status_reason, created_at, online_payments_allowed, organizations(owner_id, profiles(full_name, email))", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (q) query = query.or(`name.ilike.%${q}%,slug.ilike.%${q}%,city.ilike.%${q}%`);
  const { data: stores, count } = await query;
  const ids = (stores ?? []).map((s) => s.id);
  const { data: orders } = ids.length ? await supabase.from("orders").select("store_id").in("store_id", ids) : { data: [] };
  const orderCount = (id: string) => (orders ?? []).filter((o) => o.store_id === id).length;
  // Plan en vigueur de chaque boutique (abonnement actif le plus élevé, sinon gratuit).
  const { data: subs } = ids.length
    ? await supabase.from("store_subscriptions").select("store_id, plan_code, ends_at, plans(sort_order)").in("store_id", ids).eq("status", "active").gt("ends_at", new Date().toISOString())
    : { data: [] };
  const planOf = (id: string) =>
    (subs ?? []).filter((x) => x.store_id === id).sort((a, b) => (b.plans?.sort_order ?? 0) - (a.plans?.sort_order ?? 0))[0] ?? null;

  return (
    <PageContainer>
      <PageHeader title={t("Boutiques")} description={t("Une boutique suspendue disparaît de la page publique et ne peut plus créer de commandes.")} />
      <Panel>
        <div className="flex justify-end border-b border-line px-5 py-2.5">
          <SearchInput placeholder={t("Nom, adresse, ville")} />
        </div>
        {!stores?.length ? (
          <EmptyState title={t("Aucune boutique")} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <TH>{t("Boutique")}</TH>
                    <TH className="hidden md:table-cell">{t("Propriétaire")}</TH>
                    <TH>{t("Plan")}</TH>
                    <TH align="right">{t("Commandes")}</TH>
                    <TH>{t("Statut")}</TH>
                    <TH align="right">{t("Actions")}</TH>
                  </tr>
                </THead>
                <tbody>
                  {stores.map((s) => (
                    <TR key={s.id}>
                      <TD>
                        <p className="font-medium">{s.name}</p>
                        <p className="text-xs text-ink-3">
                          /shop/{s.slug}
                          {s.city ? ` · ${s.city}` : ""}
                          {s.phone ? ` · ${formatPhone(s.phone)}` : ""}
                        </p>
                      </TD>
                      <TD className="hidden md:table-cell">
                        <p>{s.organizations?.profiles?.full_name ?? "—"}</p>
                        <p className="text-xs text-ink-3">{s.organizations?.profiles?.email}</p>
                      </TD>
                      <TD>
                        {(() => {
                          const p = planOf(s.id);
                          return p ? (
                            <>
                              {t(PLAN_META[p.plan_code]?.name ?? p.plan_code)}
                              <div className="text-xs text-ink-3">{t("jusqu'au {date}", { date: f.date(p.ends_at) })}</div>
                            </>
                          ) : (
                            <span className="text-ink-3">{t("Gratuit")}</span>
                          );
                        })()}
                      </TD>
                      <TD align="right">{orderCount(s.id)}</TD>
                      <TD>
                        <div className="flex flex-col items-start gap-1">
                          {s.status === "suspended" ? <Badge tone="danger">{t("Suspendue")}</Badge> : s.is_published ? <Badge tone="success">{t("Publiée")}</Badge> : <Badge tone="neutral">{t("Non publiée")}</Badge>}
                          <span className="text-xs text-ink-3">{t("depuis le {date}", { date: f.date(s.created_at) })}</span>
                          {s.status_reason ? <span className="text-xs text-danger-ink">{s.status_reason}</span> : null}
                          {s.online_payments_allowed ? <Badge tone="accent">{t("Paiement en ligne")}</Badge> : null}
                        </div>
                      </TD>
                      <TD align="right">
                        <div className="flex justify-end gap-1">
                          {s.is_published && s.status === "active" ? (
                            <Link href={`/shop/${s.slug}`} target="_blank" className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[13px] text-ink-2 hover:bg-muted">
                              {t("Voir")} <ExternalLink className="size-3.5" />
                            </Link>
                          ) : null}
                          <ConfirmAction
                            label={s.online_payments_allowed ? t("Retirer le paiement en ligne") : t("Autoriser le paiement en ligne")}
                            title={s.online_payments_allowed ? t("Retirer le paiement en ligne") : t("Autoriser le paiement en ligne")}
                            description={
                              s.online_payments_allowed
                                ? t("Les clients de cette boutique ne pourront plus payer Orange Money ou MTN MoMo en ligne. Le paiement à la livraison et la confirmation manuelle restent possibles.")
                                : t("Tant que le versement direct aux vendeurs n'est pas actif, l'argent payé en ligne dans cette boutique arrive sur votre compte Notch Pay : vous devrez le reverser au commerçant.")
                            }
                            confirmLabel={s.online_payments_allowed ? t("Retirer") : t("Autoriser")}
                            variant="ghost"
                            action={setStoreOnlinePaymentsAction.bind(null, s.id, !s.online_payments_allowed)}
                          />
                          <ConfirmAction
                            label={s.status === "suspended" ? t("Réactiver") : t("Suspendre")}
                            title={s.status === "suspended" ? t("Réactiver la boutique") : t("Suspendre la boutique")}
                            confirmLabel={s.status === "suspended" ? t("Réactiver") : t("Suspendre")}
                            variant={s.status === "suspended" ? "secondary" : "danger-ghost"}
                            reason={s.status === "suspended" ? undefined : "required"}
                            action={setStoreStatusAction.bind(null, s.id, s.status === "suspended" ? "active" : "suspended")}
                          />
                        </div>
                      </TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
            <Pagination page={page} pageSize={PAGE} total={count ?? 0} makeHref={(n) => `/admin/stores?page=${n}${q ? `&q=${encodeURIComponent(q)}` : ""}`} />
          </>
        )}
      </Panel>
    </PageContainer>
  );
}
