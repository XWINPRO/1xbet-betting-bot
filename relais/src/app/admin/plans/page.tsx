import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Notice, PageContainer, PageHeader } from "@/components/ui/page";
import { getI18n } from "@/i18n/server";
import { PlanEditor } from "./plan-editor";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Plans") };
}

export default async function AdminPlansPage() {
  await requireAdmin();
  const { t } = await getI18n();
  const supabase = await createSupabaseServerClient();
  const [{ data: plans }, { data: active }, { count: storesTotal }] = await Promise.all([
    supabase.from("plans").select("*").order("sort_order"),
    supabase.from("store_subscriptions").select("store_id, plan_code, ends_at").eq("status", "active").gt("ends_at", new Date().toISOString()),
    supabase.from("stores").select("id", { count: "exact", head: true }),
  ]);
  // Nombre de boutiques par plan en vigueur (le plus élevé l'emporte).
  const rank = new Map((plans ?? []).map((p) => [p.code, p.sort_order]));
  const best = new Map<string, string>();
  for (const s of active ?? []) {
    const current = best.get(s.store_id);
    if (!current || (rank.get(s.plan_code) ?? 0) > (rank.get(current) ?? 0)) best.set(s.store_id, s.plan_code);
  }
  const counts = new Map<string, number>();
  for (const code of best.values()) counts.set(code, (counts.get(code) ?? 0) + 1);
  counts.set("free", Math.max(0, (storesTotal ?? 0) - best.size));

  return (
    <PageContainer size="narrow">
      <PageHeader title={t("Plans")} description={t("Prix et limites appliqués à toutes les boutiques. Les limites sont vérifiées par la base de données.")} />
      <Notice tone="neutral" className="mb-6">
        {t("Une baisse de limite s'applique immédiatement : une boutique au-delà de sa limite ne peut plus attribuer de course tant qu'elle n'a pas suspendu des livreurs.")}
      </Notice>
      <div className="flex flex-col gap-6">
        {(plans ?? []).map((p) => (
          <PlanEditor key={p.code} plan={p} subscribers={counts.get(p.code) ?? 0} />
        ))}
      </div>
    </PageContainer>
  );
}
