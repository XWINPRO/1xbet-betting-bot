import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { msg } from "@/i18n/msg";
import { getI18n } from "@/i18n/server";
import { JOB_STATUS } from "@/lib/status";
import { pageNumber, sanitizeSearch } from "@/lib/search";
import { param } from "@/lib/utils";
import { EmptyState, PageContainer, PageHeader } from "@/components/ui/page";
import { Panel } from "@/components/ui/panel";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { SearchInput } from "@/components/ui/client-helpers";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { RealtimeRefresher } from "@/components/realtime/realtime-refresher";
import type { JobStatus } from "@/types/domain";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Livraisons") };
}
const PAGE = 30;
const TABS: { key: string; label: string; statuses: JobStatus[] | null }[] = [
  { key: "active", label: msg("En cours"), statuses: ["offered", "accepted", "picked_up", "in_transit"] },
  { key: "pending", label: msg("Sans livreur"), statuses: ["pending"] },
  { key: "done", label: msg("Livrées"), statuses: ["delivered"] },
  { key: "issues", label: msg("Échecs et annulations"), statuses: ["failed", "cancelled"] },
  { key: "all", label: msg("Toutes"), statuses: null },
];

export default async function AdminDeliveriesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const { t, f } = await getI18n();
  const sp = await searchParams;
  const tab = TABS.find((x) => x.key === param(sp.tab)) ?? TABS[4];
  const q = sanitizeSearch(param(sp.q));
  const page = pageNumber(param(sp.page));
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("delivery_jobs")
    .select("id, reference, status, pickup_address, dropoff_name, dropoff_address, collect_amount, currency, created_at, stores(name), couriers(full_name)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (tab.statuses) query = query.in("status", tab.statuses);
  if (q) query = query.or(`reference.ilike.%${q}%,dropoff_name.ilike.%${q}%,dropoff_phone.ilike.%${q}%,dropoff_address.ilike.%${q}%`);
  const { data: jobs, count } = await query;
  const href = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab: tab.key, q, ...patch })) if (v) params.set(k, v);
    return `/admin/deliveries?${params.toString()}`;
  };

  return (
    <PageContainer size="wide">
      <RealtimeRefresher channel="admin-deliveries" tables={["delivery_jobs"]} debounceMs={1500} />
      <PageHeader title={t("Livraisons")} description={t("Livraisons de toutes les boutiques. Recherchez une course pour voir les parties concernées et intervenir.")} />
      <Panel>
        <div className="flex flex-col gap-3 border-b border-line px-5 pt-2 lg:flex-row lg:items-end lg:justify-between">
          <FilterTabs active={tab.key} items={TABS.map((x) => ({ key: x.key, label: t(x.label), href: href({ tab: x.key, page: null }) }))} />
          <div className="flex gap-2 pb-2.5">
            <SearchInput placeholder={t("Référence, destinataire, adresse")} />
          </div>
        </div>
        {!jobs?.length ? (
          <EmptyState title={t("Aucune course")} />
        ) : (
          <>
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <TH>{t("Course")}</TH>
                    <TH>{t("Boutique")}</TH>
                    <TH className="hidden md:table-cell">{t("Destination")}</TH>
                    <TH>{t("Livreur")}</TH>
                    <TH>{t("Statut")}</TH>
                    <TH align="right" className="hidden lg:table-cell">{t("À encaisser")}</TH>
                  </tr>
                </THead>
                <tbody>
                  {jobs.map((j) => (
                    <TR key={j.id}>
                      <TD>
                        <Link href={`/admin/deliveries/${j.id}`} className="font-mono text-[13px] font-medium hover:text-accent">
                          {j.reference}
                        </Link>
                        <p className="text-xs text-ink-3">{f.dateTime(j.created_at)}</p>
                      </TD>
                      <TD>
                        <p className="max-w-[180px] truncate">{j.stores?.name ?? "—"}</p>
                      </TD>
                      <TD className="hidden max-w-[260px] md:table-cell">
                        <p className="truncate">{j.dropoff_name}</p>
                        <p className="truncate text-xs text-ink-3">{j.dropoff_address}</p>
                      </TD>
                      <TD>{j.couriers?.full_name ?? <span className="text-warning-ink">{t("À attribuer")}</span>}</TD>
                      <TD>
                        <StatusBadge map={JOB_STATUS} value={j.status} />
                      </TD>
                      <TD align="right" className="hidden lg:table-cell">
                        {Number(j.collect_amount) > 0 ? f.money(j.collect_amount, j.currency) : "—"}
                      </TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
            <Pagination page={page} pageSize={PAGE} total={count ?? 0} makeHref={(n) => href({ page: String(n) })} />
          </>
        )}
      </Panel>
    </PageContainer>
  );
}
