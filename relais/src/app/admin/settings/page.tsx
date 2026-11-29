import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { mapServices } from "@/lib/server-env";
import { whatsappCloudStatus } from "@/lib/messaging";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Panel, PanelHeader, DescriptionList } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { SettingRow } from "@/components/admin/setting-row";
import { msg } from "@/i18n/msg";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Paramètres") };
}

type SettingMeta = { label: string; description: string; unit?: string; group: string; placeholder?: string };

const GROUP_BILLING = msg("Paiement des abonnements");
const GROUP_GPS = msg("Géolocalisation");
const GROUP_AVAILABILITY = msg("Disponibilité");
const GROUP_OTHER = msg("Autres");

const SETTINGS: Record<string, SettingMeta> = {
  "billing.payee_name": {
    label: msg("Nom du bénéficiaire"),
    description: msg("Nom affiché aux commerçants pour vérifier le destinataire du paiement."),
    group: GROUP_BILLING,
    placeholder: msg("Nom de votre entreprise"),
  },
  "billing.orange_money_number": {
    label: msg("Numéro Orange Money"),
    description: msg("Numéro qui reçoit les paiements d'abonnement. Laissez vide pour ne pas proposer ce moyen."),
    group: GROUP_BILLING,
    placeholder: "6 90 00 00 00",
  },
  "billing.mtn_momo_number": {
    label: msg("Numéro MTN Mobile Money"),
    description: msg("Numéro qui reçoit les paiements d'abonnement. Laissez vide pour ne pas proposer ce moyen."),
    group: GROUP_BILLING,
    placeholder: "6 70 00 00 00",
  },
  "location.active_interval_s": {
    label: msg("Fréquence GPS en course"),
    description: msg("Intervalle d'envoi de la position pendant une course active."),
    unit: "s",
    group: GROUP_GPS,
  },
  "location.idle_interval_s": {
    label: msg("Fréquence GPS en attente"),
    description: msg("Intervalle d'envoi de la position lorsque le livreur est disponible sans course."),
    unit: "s",
    group: GROUP_GPS,
  },
  "location.stale_after_s": {
    label: msg("Position considérée obsolète après"),
    description: msg("Au-delà de ce délai sans mise à jour, la position est affichée comme obsolète."),
    unit: "s",
    group: GROUP_GPS,
  },
  "tracking.retention_days": {
    label: msg("Conservation de l'historique GPS"),
    description: msg("Durée de conservation de l'historique des positions GPS."),
    unit: "j",
    group: GROUP_GPS,
  },
  "courier.offline_after_s": {
    label: msg("Livreur hors ligne après"),
    description: msg("Au-delà de ce délai sans signal, le livreur est considéré hors ligne."),
    unit: "s",
    group: GROUP_AVAILABILITY,
  },
  "courier.auto_unavailable_after_s": {
    label: msg("Retour automatique en indisponible après"),
    description: msg("Un livreur « disponible » sans signal depuis ce délai repasse automatiquement indisponible."),
    unit: "s",
    group: GROUP_AVAILABILITY,
  },
};
const ORDER = Object.keys(SETTINGS);

export default async function AdminSettingsPage() {
  await requireAdmin();
  const { t } = await getI18n();
  const supabase = await createSupabaseServerClient();
  const { data: settings } = await supabase.from("platform_settings").select("*").order("key");
  const sorted = [...(settings ?? [])].sort((a, b) => (ORDER.indexOf(a.key) + 1 || 99) - (ORDER.indexOf(b.key) + 1 || 99));
  const groups = new Map<string, typeof sorted>();
  for (const s of sorted) {
    const g = SETTINGS[s.key]?.group ?? GROUP_OTHER;
    groups.set(g, [...(groups.get(g) ?? []), s]);
  }
  const wa = whatsappCloudStatus();

  return (
    <PageContainer size="narrow">
      <PageHeader title={t("Paramètres de la plateforme")} description={t("Chaque modification est enregistrée dans le journal d'activité.")} />
      <div className="flex flex-col gap-6">
        {[...groups.entries()].map(([group, items]) => (
          <Panel key={group}>
            <PanelHeader title={t(group)} />
            <div className="divide-y divide-line">
              {items.map((s) => {
                const meta = SETTINGS[s.key];
                return (
                  <SettingRow
                    key={s.key}
                    settingKey={s.key}
                    label={meta ? t(meta.label) : s.key}
                    unit={meta?.unit}
                    placeholder={meta?.placeholder ? t(meta.placeholder) : undefined}
                    description={meta ? t(meta.description) : s.description}
                    value={typeof s.value === "boolean" ? s.value : typeof s.value === "string" ? s.value : Number(s.value)}
                  />
                );
              })}
            </div>
          </Panel>
        ))}
        <Panel>
          <PanelHeader title={t("Services externes")} description={t("Configurés par variables d'environnement sur le serveur.")} />
          <div className="px-5 py-2">
            <DescriptionList
              items={[
                { label: t("Fond de carte"), value: <Badge tone="success">OpenStreetMap</Badge> },
                {
                  label: t("Recherche d'adresse"),
                  value: mapServices.geocoding ? <Badge tone="success">{t("Configurée")}</Badge> : <Badge tone="neutral">{t("Non configurée (GEOCODING_URL)")}</Badge>,
                },
                {
                  label: t("Calcul d'itinéraire"),
                  value: mapServices.routing ? (
                    <Badge tone="success">{t("Configuré")}</Badge>
                  ) : (
                    <Badge tone="neutral">{t("Non configuré (ROUTING_URL) — pas de trajet ni d'heure d'arrivée")}</Badge>
                  ),
                },
                {
                  label: t("WhatsApp Business API"),
                  value: wa.configured ? <Badge tone="success">{t("Configurée")}</Badge> : <Badge tone="neutral">{t("Non configurée — liens wa.me utilisés")}</Badge>,
                },
                { label: t("Paiement mobile (API)"), value: <Badge tone="neutral">{t("Aucun prestataire connecté")}</Badge> },
              ]}
            />
          </div>
        </Panel>
      </div>
    </PageContainer>
  );
}
