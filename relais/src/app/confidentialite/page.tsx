import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Politique de confidentialité") };
}

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />;
}
