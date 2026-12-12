import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { mapServices, mesombKeysStatus, onlinePaymentsEnabled } from "@/lib/server-env";
import { paymentsLinked } from "@/lib/payments/online";
import { linkOnlinePaymentsAction } from "@/lib/actions/admin";
import { ConfirmAction } from "@/components/admin/confirm-action";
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
const GROUP_LEGAL = msg("Informations légales");
const GROUP_PAYMENTS = msg("Paiement en ligne");

const SETTINGS: Record<string, SettingMeta> = {
  "payments.free_commission_percent": {
    label: msg("Commission sur les ventes (plan gratuit)"),
    description: msg("Pourcentage prélevé sur chaque vente payée en ligne par une boutique au plan gratuit. Les plans payants n'en paient pas. Entre 0 et 50."),
    unit: "%",
    group: GROUP_PAYMENTS,
  },
  "payments.escrow_hours": {
    label: msg("Délai de réclamation du client"),
    description: msg("Après la livraison, le client a ce délai pour confirmer la réception ou demander un remboursement. Ensuite, le vendeur est payé automatiquement."),
    unit: "h",
    group: GROUP_PAYMENTS,
  },
  "payments.tick_url": {
    label: msg("Adresse de traitement des paiements"),
    description: msg("Adresse du site appelée par la base pour envoyer les versements. À changer seulement si le nom de domaine du site change."),
    group: GROUP_PAYMENTS,
    placeholder: "https://…/api/payments/tick",
  },
  "legal.operator_name": {
    label: msg("Nom de l'exploitant"),
    description: msg("Affiché dans les conditions d'utilisation et la politique de confidentialité."),
    group: GROUP_LEGAL,
    placeholder: "MonColis Express",
  },
  "legal.contact_email": {
    label: msg("E-mail de contact"),
    description: msg("Adresse publique pour les questions et les demandes sur les données personnelles."),
    group: GROUP_LEGAL,
    placeholder: "contact@exemple.com",
  },
  "legal.contact_phone": {
    label: msg("Téléphone de contact"),
    description: msg("Numéro public (WhatsApp ou appel). Laissez vide pour ne pas l'afficher."),
    group: GROUP_LEGAL,
    placeholder: "6 90 00 00 00",
  },
  "legal.city": {
    label: msg("Ville"),
    description: msg("Ville de l'exploitant, affichée dans les pages légales."),
    group: GROUP_LEGAL,
    placeholder: "Yaoundé, Cameroun",
  },
  "billing.payee_name": {
    label: msg("Nom du bénéficiaire"),
    description: msg("Nom affiché aux commerçants pour vérifier le destinataire du paiement."),
    group: GROUP_BILLING,
    placeholder: msg("Nom de votre entreprise"),
  },
  "billing.orange_money_number": {
    label: msg("Numéro Orange Money"),
    description: msg("Utilisé seulement si le paiement en ligne est coupé : le commerçant envoie l'argent à ce numéro puis vous validez à la main."),
    group: GROUP_BILLING,
    placeholder: "6 90 00 00 00",
  },
  "billing.mtn_momo_number": {
    label: msg("Numéro MTN Mobile Money"),
    description: msg("Utilisé seulement si le paiement en ligne est coupé : le commerçant envoie l'argent à ce numéro puis vous validez à la main."),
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
  const linked = await paymentsLinked();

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
                {
                  label: t("Paiement Mobile Money en ligne (MeSomb)"),
                  value: !onlinePaymentsEnabled ? (
                    <Badge tone="neutral">
                      {mesombKeysStatus.application || mesombKeysStatus.access || mesombKeysStatus.secret
                        ? t("Clés incomplètes : il faut MESOMB_APPLICATION_KEY, MESOMB_ACCESS_KEY et MESOMB_SECRET_KEY")
                        : t("Non configuré — ajoutez les clés MeSomb dans Vercel")}
                    </Badge>
                  ) : linked ? (
                    <Badge tone="success">{t("Connecté")}</Badge>
                  ) : (
                    <Badge tone="warning">{t("Clés présentes, à connecter")}</Badge>
                  ),
                },
              ]}
            />
          </div>
          {onlinePaymentsEnabled ? (
            <div className="flex flex-col items-start gap-2 border-t border-line px-5 py-4">
              <p className="text-[13px] text-ink-3">
                {linked
                  ? t("Le site et la base sont reliés : les paiements se confirment seuls et les vendeurs sont payés automatiquement.")
                  : t("Dernière étape : relier le site à la base pour que les paiements se confirment seuls. Aucun secret à saisir.")}
              </p>
              <ConfirmAction
                label={linked ? t("Reconnecter le paiement en ligne") : t("Connecter le paiement en ligne")}
                title={t("Connecter le paiement en ligne")}
                description={t("Le serveur enregistre l'empreinte de sa clé interne dans la base. À refaire seulement si la clé secrète MeSomb change.")}
                confirmLabel={t("Connecter")}
                variant={linked ? "secondary" : "primary"}
                action={linkOnlinePaymentsAction}
              />
            </div>
          ) : null}
        </Panel>
      </div>
    </PageContainer>
  );
}
