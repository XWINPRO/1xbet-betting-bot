import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TrackingView } from "@/components/tracking/tracking-view";
import { OrderTrackingView } from "@/components/tracking/order-tracking-view";
import { onlinePaymentsEnabled } from "@/lib/server-env";
import { PublicHeader } from "@/components/layout/public-header";
import { env } from "@/lib/env";
import { getI18n } from "@/i18n/server";
import type { OrderTrackingPayload, TrackingPayload } from "@/types/domain";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Suivi de commande"), robots: { index: false, follow: false } };
}

export default async function TrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) notFound();
  const supabase = await createSupabaseServerClient();

  // Lien de suivi d'une commande (envoyé dès la commande) ; sinon, lien d'une course.
  const { data: order } = await supabase.rpc("get_order_tracking", { p_token: token });
  if (order) {
    const o = order as unknown as OrderTrackingPayload;
    const { t } = await getI18n();
    let storeAllowsOnline = false;
    if (onlinePaymentsEnabled && o.store.slug) {
      const { data: st } = await supabase.from("stores").select("online_payments_allowed").eq("slug", o.store.slug).maybeSingle();
      storeAllowsOnline = Boolean(st?.online_payments_allowed);
    }
    // « J'ai bien reçu » n'est proposé qu'au navigateur qui a payé (clé déposée lors du paiement).
    let isBuyer = false;
    const buyerKey = (await cookies()).get(`mcb_${token}`)?.value;
    if (o.escrow && buyerKey) {
      const { data: buyer } = await supabase.rpc("order_buyer_status", { p_token: token, p_key: buyerKey });
      isBuyer = buyer === true;
    }
    return (
      <div className="min-h-dvh bg-canvas">
        <PublicHeader store={o.store.name ? { name: o.store.name, slug: o.store.slug, logo_path: o.store.logo_path } : null} />
        <main className="mx-auto max-w-2xl px-4 py-6">
          <OrderTrackingView token={token} initial={o} paymentsEnabled={onlinePaymentsEnabled && storeAllowsOnline} initialIsBuyer={isBuyer} />
          <p className="mt-8 text-center text-xs text-ink-4">{t("Suivi fourni par {app}.", { app: env.appName })}</p>
        </main>
      </div>
    );
  }

  const { data } = await supabase.rpc("get_tracking", { p_token: token });
  if (!data) notFound();
  const tracking = data as unknown as TrackingPayload;
  const { t } = await getI18n();

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader store={tracking.store.name ? { name: tracking.store.name, slug: tracking.store.slug, logo_path: tracking.store.logo_path } : null} />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <TrackingView token={token} initial={tracking} />
        <p className="mt-8 text-center text-xs text-ink-4">
          {tracking.tracking_level === "live"
            ? t("Suivi fourni par {app}. La position affichée est celle transmise par le téléphone du livreur ; elle n'est visible que pendant la course.", { app: env.appName })
            : t("Suivi fourni par {app}.", { app: env.appName })}
        </p>
      </main>
    </div>
  );
}
