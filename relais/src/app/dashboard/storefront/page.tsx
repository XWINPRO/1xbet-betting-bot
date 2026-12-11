import { getI18n } from "@/i18n/server";
import type { Metadata } from "next";
import { requireStoreOwner, getSiteUrl } from "@/lib/auth";
import { onlinePaymentsEnabled } from "@/lib/server-env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { StorefrontForm } from "./storefront-form";
import { defaultHours } from "@/lib/hours";
import type { OpeningHoursDay } from "@/types/domain";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Boutique en ligne") };
}

export default async function StorefrontPage() {
  const ctx = await requireStoreOwner();
  const { t } = await getI18n();
  const supabase = await createSupabaseServerClient();
  const { data: s } = await supabase.from("stores").select("*").eq("id", ctx.storeId).single();
  const site = await getSiteUrl();
  if (!s) return null;
  const hours = (s.opening_hours as unknown as OpeningHoursDay[])?.length === 7 ? (s.opening_hours as unknown as OpeningHoursDay[]) : defaultHours();
  return (
    <PageContainer>
      <PageHeader title={t("Boutique en ligne")} description={t("Votre page publique : identité, contact, horaires, conditions de livraison et paiement.")} />
      <StorefrontForm
        storeId={ctx.storeId}
        siteUrl={site}
        onlinePayments={onlinePaymentsEnabled && Boolean(s.online_payments_allowed)}
        initial={{
          name: s.name,
          slug: s.slug,
          description: s.description ?? "",
          category: s.category ?? "",
          phone: s.phone ?? "",
          whatsapp: s.whatsapp ?? "",
          email: s.email ?? "",
          address: s.address ?? "",
          city: s.city ?? "",
          lat: s.lat,
          lng: s.lng,
          logo_path: s.logo_path,
          banner_path: s.banner_path,
          opening_hours: hours,
          delivery_terms: s.delivery_terms ?? "",
          default_delivery_fee: String(Number(s.default_delivery_fee)),
          accepted_payment_methods: s.accepted_payment_methods,
          is_published: s.is_published,
          deposit_percent: s.deposit_percent === null ? "" : String(s.deposit_percent),
          preorder_requires_payment: s.preorder_requires_payment,
          payment_window_minutes: String(s.payment_window_minutes),
        }}
      />
    </PageContainer>
  );
}
