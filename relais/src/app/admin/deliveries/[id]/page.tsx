import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { getSiteUrl, requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminCancelJobAction } from "@/lib/actions/admin";
import { formatPhone } from "@/lib/phone";
import { toLatLng } from "@/lib/geo";
import { CLAIM_CATEGORY, CLAIM_STATUS, JOB_STATUS, PACKAGE_TYPES, PAYMENT_METHOD, PAYMENT_STATUS, TRANSACTION_STATUS } from "@/lib/status";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Panel, PanelHeader, DescriptionList } from "@/components/ui/panel";
import { StatusBadge, Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/client-helpers";
import { LiveCourierMap, type LivePosition } from "@/components/delivery/live-courier-map";
import { RealtimeRefresher } from "@/components/realtime/realtime-refresher";
import { ConfirmAction } from "@/components/admin/confirm-action";
import { msg } from "@/i18n/msg";
import { getI18n } from "@/i18n/server";
import type { JobStatus } from "@/types/domain";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Course") };
}

const EVENT_LABEL: Record<string, string> = {
  created: msg("Course créée"),
  status_changed: msg("Statut"),
  courier_assigned: msg("Proposée à"),
  courier_unassigned: msg("Livreur retiré"),
  offer_declined: msg("Proposition refusée"),
  issue_reported: msg("Problème signalé"),
  recipient_confirmed: msg("Réception confirmée par le destinataire"),
};

const ASSIGNMENT_LABEL: Record<string, string> = {
  offered: msg("Proposée"),
  accepted: msg("Acceptée"),
  declined: msg("Refusée"),
  revoked: msg("Retirée"),
};

export default async function AdminJobPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { t, f } = await getI18n();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: job } = await supabase
    .from("delivery_jobs")
    .select("*, stores(name, slug, phone), couriers(id, full_name, phone), orders!delivery_jobs_order_id_fkey(reference)")
    .eq("id", id)
    .maybeSingle();
  if (!job) notFound();
  const [{ data: events }, { data: assignments }, { data: txs }, { data: claims }, { data: positionRes }, { data: stale }] = await Promise.all([
    supabase.from("delivery_events").select("id, type, status, message, created_at").eq("job_id", id).order("created_at"),
    supabase.from("delivery_assignments").select("*, couriers(full_name)").eq("job_id", id).order("offered_at"),
    supabase.from("transactions").select("*").eq("job_id", id).order("created_at"),
    supabase.from("claims").select("id, reference, category, status, description, created_at").eq("job_id", id).order("created_at"),
    supabase.rpc("job_courier_position", { p_job_id: id }),
    supabase.from("platform_settings").select("value").eq("key", "location.stale_after_s").maybeSingle(),
  ]);
  const site = await getSiteUrl();
  const trackingUrl = `${site}/track/${job.tracking_token}`;
  const staleAfter = Number(stale?.value ?? 120);
  const position = ((positionRes as { position: LivePosition } | null)?.position ?? null) as LivePosition;
  const pickup = toLatLng(job.pickup_lat, job.pickup_lng);
  const c = job.couriers;
  const closed = ["delivered", "failed", "cancelled"].includes(job.status);

  return (
    <PageContainer>
      <RealtimeRefresher channel={`admin-job-${id}`} tables={["delivery_jobs"]} filter={`id=eq.${id}`} />
      <PageHeader
        back={{ href: "/admin/deliveries", label: t("Livraisons") }}
        title={<span className="font-mono">{job.reference}</span>}
        meta={
          <>
            <StatusBadge map={JOB_STATUS} value={job.status as JobStatus} />
            {job.stores?.name ? <Tag>{job.stores.name}</Tag> : null}
          </>
        }
        description={`${t("Créée le {date}", { date: f.dateTime(job.created_at) })}${job.orders?.reference ? ` · ${t("commande {ref}", { ref: job.orders.reference })}` : ""}`}
        actions={
          !closed ? (
            <ConfirmAction
              label={t("Annuler la course")}
              variant="danger-ghost"
              title={t("Annuler la course")}
              description={t("La boutique et le livreur le voient immédiatement. La commande reste ouverte.")}
              confirmLabel={t("Annuler la course")}
              reason="required"
              action={adminCancelJobAction.bind(null, job.id)}
            />
          ) : null
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel>
            <PanelHeader title={t("Parties concernées")} />
            <div className="px-5 py-2">
              <DescriptionList
                items={[
                  { label: t("Boutique"), value: `${job.stores?.name ?? "—"}${job.stores?.phone ? ` · ${formatPhone(job.stores.phone)}` : ""}` },
                  { label: t("Collecte"), value: `${job.pickup_name ?? ""} — ${job.pickup_address}${job.pickup_phone ? ` · ${formatPhone(job.pickup_phone)}` : ""}` },
                  { label: t("Destinataire"), value: `${job.dropoff_name} · ${formatPhone(job.dropoff_phone)}` },
                  { label: t("Destination"), value: job.dropoff_address },
                  { label: t("Livreur"), value: c ? `${c.full_name} · ${formatPhone(c.phone)}` : <span className="text-warning-ink">{t("Non attribué")}</span> },
                  {
                    label: t("Colis"),
                    value: [job.package_type && PACKAGE_TYPES[job.package_type] ? t(PACKAGE_TYPES[job.package_type]) : null, job.package_description].filter(Boolean).join(" — ") || "—",
                  },
                  ...(job.instructions ? [{ label: t("Instructions"), value: job.instructions }] : []),
                  { label: t("Distance"), value: job.distance_km ? t("{distance} (à vol d'oiseau)", { distance: f.distance(job.distance_km) }) : "—" },
                  { label: t("Frais de livraison"), value: f.money(job.price, job.currency) },
                  {
                    label: t("À encaisser"),
                    value: Number(job.collect_amount) > 0 ? `${f.money(job.collect_amount, job.currency)}${job.cash_collected ? ` · ${t("déclaré encaissé")}` : ""}` : "—",
                  },
                  {
                    label: t("Paiement"),
                    value: (
                      <span className="flex items-center gap-2">
                        {t(PAYMENT_METHOD[job.payment_method])} <StatusBadge map={PAYMENT_STATUS} value={job.payment_status} />
                      </span>
                    ),
                  },
                  ...(job.failure_reason ? [{ label: t("Motif d'échec"), value: job.failure_reason }] : []),
                  ...(job.cancel_reason ? [{ label: t("Motif d'annulation"), value: t(job.cancel_reason) }] : []),
                ]}
              />
            </div>
          </Panel>
          <Panel>
            <PanelHeader title={t("Chronologie")} />
            <ol className="px-5 py-3">
              {(events ?? []).map((e) => (
                <li key={e.id} className="flex gap-3 py-1.5 text-[13px]">
                  <span className="w-32 shrink-0 text-xs text-ink-3 tabular">{f.dateTime(e.created_at)}</span>
                  <span>
                    {EVENT_LABEL[e.type] ? t(EVENT_LABEL[e.type]) : e.type}
                    {e.type === "status_changed" && e.status ? ` : ${t(JOB_STATUS[e.status as JobStatus].label)}` : ""}
                    {e.message ? (
                      <span className="text-ink-3"> — {e.type === "issue_reported" && CLAIM_CATEGORY[e.message] ? t(CLAIM_CATEGORY[e.message]) : e.message}</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
          {assignments?.length ? (
            <Panel>
              <PanelHeader title={t("Propositions aux livreurs")} />
              <ul className="divide-y divide-line">
                {assignments.map((a) => (
                  <li key={a.id} className="flex items-center justify-between px-5 py-2.5 text-[13px]">
                    <span>{a.couriers?.full_name}</span>
                    <span className="text-xs text-ink-3">
                      {t(ASSIGNMENT_LABEL[a.status] ?? a.status)} · {f.dateTime(a.responded_at ?? a.offered_at)}
                      {a.note ? ` · ${a.note}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
        <div className="flex flex-col gap-6">
          <Panel className="overflow-hidden">
            <PanelHeader title={t("Suivi")} />
            <div className="p-4">
              <LiveCourierMap
                jobId={job.id}
                courierId={job.courier_id}
                courierName={c?.full_name}
                initialPosition={position}
                pickup={pickup}
                dropoff={toLatLng(job.dropoff_lat, job.dropoff_lng)}
                live={["accepted", "picked_up", "in_transit"].includes(job.status) && job.tracking_active}
                staleAfterSeconds={staleAfter}
                height={240}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyButton value={trackingUrl} label={t("Copier le lien de suivi")} />
                <Button asChild size="sm" variant="ghost">
                  <Link href={`/track/${job.tracking_token}`} target="_blank">
                    {t("Ouvrir")} <ExternalLink />
                  </Link>
                </Button>
              </div>
            </div>
          </Panel>
          <Panel>
            <PanelHeader title={t("Transactions")} />
            {txs?.length ? (
              <ul className="divide-y divide-line">
                {txs.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between px-5 py-2.5 text-[13px]">
                    <span>
                      {f.money(tx.amount, tx.currency)} · {t(PAYMENT_METHOD[tx.method])}
                    </span>
                    <StatusBadge map={TRANSACTION_STATUS} value={tx.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-[13px] text-ink-3">{t("Aucune transaction.")}</p>
            )}
          </Panel>
          <Panel>
            <PanelHeader title={t("Réclamations")} />
            {claims?.length ? (
              <ul className="divide-y divide-line">
                {claims.map((cl) => (
                  <li key={cl.id} className="px-5 py-2.5 text-[13px]">
                    <div className="flex items-center justify-between">
                      <Link href={`/admin/claims?q=${cl.reference}`} className="font-mono text-xs hover:text-accent">
                        {cl.reference}
                      </Link>
                      <StatusBadge map={CLAIM_STATUS} value={cl.status} />
                    </div>
                    <p className="text-ink-2">{CLAIM_CATEGORY[cl.category] ? t(CLAIM_CATEGORY[cl.category]) : cl.category}</p>
                    <p className="text-xs text-ink-3">{cl.description}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-[13px] text-ink-3">{t("Aucune réclamation.")}</p>
            )}
          </Panel>
        </div>
      </div>
    </PageContainer>
  );
}
