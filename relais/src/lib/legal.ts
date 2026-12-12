import "server-only";

import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { env } from "@/lib/env";
import type { Locale } from "@/i18n/config";

/** Coordonnées de l'exploitant, réglées dans /admin/settings (groupe « Informations légales »). */
export type LegalInfo = { operatorName: string; contactEmail: string; contactPhone: string; city: string };

export const getLegalInfo = cache(async (): Promise<LegalInfo> => {
  const fallback: LegalInfo = { operatorName: env.appName, contactEmail: "", contactPhone: "", city: "" };
  if (!env.supabaseUrl || !env.supabaseKey) return fallback;
  const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data } = await supabase.rpc("get_legal_info");
  const v = (data ?? {}) as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
  return {
    operatorName: str(v.operator_name) || fallback.operatorName,
    contactEmail: str(v.contact_email),
    contactPhone: str(v.contact_phone),
    city: str(v.city),
  };
});

export type LegalSection = { heading: string; paragraphs?: string[]; bullets?: string[] };
export type LegalDocument = { title: string; updated: string; intro: string; sections: LegalSection[] };

const UPDATED = { fr: "Dernière mise à jour : 11 décembre 2026", en: "Last updated: 11 December 2026" };

/** Remplace {app}, {operator}, {city}, {contact} dans un texte. */
function fill(text: string, vars: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

function contactLine(info: LegalInfo, locale: Locale) {
  const parts = [info.contactEmail, info.contactPhone].filter(Boolean);
  if (parts.length) return parts.join(" · ");
  return locale === "en"
    ? "the contact details published on this page (being completed)"
    : "les coordonnées publiées sur cette page (en cours de mise à jour)";
}

function vars(info: LegalInfo, locale: Locale) {
  return {
    app: env.appName,
    operator: info.operatorName,
    city: info.city || (locale === "en" ? "Cameroon" : "Cameroun"),
    contact: contactLine(info, locale),
  };
}

function render(doc: LegalDocument, v: Record<string, string>): LegalDocument {
  return {
    title: fill(doc.title, v),
    updated: doc.updated,
    intro: fill(doc.intro, v),
    sections: doc.sections.map((s) => ({
      heading: fill(s.heading, v),
      paragraphs: s.paragraphs?.map((p) => fill(p, v)),
      bullets: s.bullets?.map((b) => fill(b, v)),
    })),
  };
}

// ---------------------------------------------------------------------
// Conditions d'utilisation
// ---------------------------------------------------------------------

const TERMS_FR: LegalDocument = {
  title: "Conditions d'utilisation de {app}",
  updated: UPDATED.fr,
  intro:
    "{app} est un service en ligne exploité par {operator} ({city}). Il permet aux commerçants de vendre par liens WhatsApp, de recevoir des commandes, de gérer leurs livreurs et de faire suivre les colis à leurs clients. En utilisant le service, vous acceptez ces conditions.",
  sections: [
    {
      heading: "1. Qui fait quoi",
      bullets: [
        "Le commerçant est le vendeur. Il fixe ses produits, ses prix, ses frais de livraison et ses conditions, et il est seul responsable de ce qu'il vend, de la livraison et des éventuels échanges ou remboursements.",
        "Le client achète auprès du commerçant, pas auprès de {app}.",
        "Le livreur travaille pour le commerçant qui l'a invité. {app} n'emploie pas de livreurs.",
        "{app} fournit l'outil technique : boutique en ligne, liens de commande, suivi des livraisons et des paiements.",
      ],
    },
    {
      heading: "2. Compte",
      paragraphs: [
        "Vous devez donner des informations exactes (nom, téléphone, e-mail) et garder votre mot de passe secret. Toute action faite depuis votre compte est réputée faite par vous. Prévenez-nous sans attendre si vous pensez que votre compte est utilisé par quelqu'un d'autre.",
      ],
    },
    {
      heading: "3. Ce qui est interdit",
      bullets: [
        "vendre des produits illégaux, contrefaits, dangereux ou trompeurs ;",
        "publier de fausses informations sur un produit, un prix ou une livraison ;",
        "utiliser le service pour arnaquer, harceler ou collecter des données sans droit ;",
        "tenter de perturber le service ou d'accéder aux données d'autres boutiques.",
      ],
      paragraphs: [
        "En cas de manquement, {operator} peut suspendre la boutique ou le compte concerné, après avertissement sauf urgence.",
      ],
    },
    {
      heading: "4. Abonnements des commerçants",
      paragraphs: [
        "L'ouverture d'une boutique est gratuite. Les plans payants (livreurs, suivi en direct) sont affichés avec leur prix en FCFA dans l'espace Abonnement. Ils se paient en ligne par Orange Money ou MTN MoMo et sont activés dès que le paiement est confirmé.",
        "Un abonnement court jusqu'à la fin de la période payée. Il n'est pas remboursé une fois activé, sauf erreur de notre part. À l'échéance, la boutique repasse au plan gratuit : rien n'est supprimé, mais les fonctions payantes sont bloquées.",
      ],
    },
    {
      heading: "5. Paiements des clients",
      paragraphs: [
        "Selon les choix du commerçant, le client paie à la livraison ou en ligne par Mobile Money. Les paiements en ligne sont traités par MeSomb, prestataire de paiement. {app} ne voit ni ne conserve votre code Mobile Money. Une commande n'est confirmée qu'une fois le paiement validé par MeSomb.",
        "Un paiement en ligne est conservé par {operator} jusqu'à la réception. Seul le client, depuis le téléphone qui a payé, peut confirmer la réception ou demander un remboursement ; le commerçant ne peut pas déclarer lui-même livrée une commande payée en ligne. Après la livraison, le client dispose de 48 heures pour le faire ; sans réponse dans ce délai, la somme revient au commerçant. Si le client demande un remboursement, le commerçant l'accepte ou le refuse ; en cas de désaccord, {operator} tranche. Un remboursement accordé avant la livraison annule la commande.",
        "La somme qui revient au commerçant s'ajoute à son solde, qu'il retire quand il le souhaite sur son numéro Orange Money ou MTN, à partir du montant minimum affiché dans son espace. Les frais de l'opérateur pour chaque retrait sont déduits de son solde.",
        "Si une commande payée en ligne est annulée, le client est remboursé automatiquement sur le numéro qui a payé. Une commande non payée dans le délai affiché est annulée automatiquement et le stock est libéré.",
        "Les frais du prestataire de paiement sont déduits de la somme qui revient au commerçant. Pour les boutiques au plan gratuit, {operator} prélève aussi une commission sur chaque vente payée en ligne ; son taux est affiché dans l'espace du commerçant.",
      ],
    },
    {
      heading: "6. Livraison et suivi",
      paragraphs: [
        "Le client reçoit un lien de suivi personnel. Selon le plan du commerçant, ce lien montre les étapes de la livraison et, pendant la course, la position du livreur. Le partage de position du livreur ne fonctionne que pendant son service.",
      ],
    },
    {
      heading: "7. Disponibilité et responsabilité",
      paragraphs: [
        "Nous faisons de notre mieux pour que le service fonctionne en continu, sans pouvoir le garantir (maintenance, panne de réseau, de prestataire ou de téléphone). {operator} n'est pas responsable des litiges entre commerçants, clients et livreurs sur les produits, les prix ou la livraison, ni des pertes indirectes.",
      ],
    },
    {
      heading: "8. Fin d'utilisation",
      paragraphs: [
        "Vous pouvez cesser d'utiliser le service à tout moment et demander la suppression de votre compte. Les informations que la loi nous oblige à garder (par exemple les traces de paiement) sont conservées le temps nécessaire.",
      ],
    },
    {
      heading: "9. Modifications, droit applicable et contact",
      paragraphs: [
        "Ces conditions peuvent évoluer ; la date de mise à jour figure en haut de la page, et les changements importants sont annoncés dans le service. Elles sont soumises au droit camerounais.",
        "Contact : {operator}, {city} — {contact}.",
      ],
    },
  ],
};

const TERMS_EN: LegalDocument = {
  title: "{app} terms of use",
  updated: UPDATED.en,
  intro:
    "{app} is an online service run by {operator} ({city}). It lets merchants sell through WhatsApp links, receive orders, manage their couriers and let customers track their parcels. By using the service, you accept these terms.",
  sections: [
    {
      heading: "1. Who does what",
      bullets: [
        "The merchant is the seller. They set their products, prices, delivery fees and terms, and are solely responsible for what they sell, for delivery and for any exchange or refund.",
        "The customer buys from the merchant, not from {app}.",
        "Couriers work for the merchant who invited them. {app} does not employ couriers.",
        "{app} provides the technical tool: online store, order links, delivery and payment tracking.",
      ],
    },
    {
      heading: "2. Account",
      paragraphs: [
        "You must give accurate information (name, phone, email) and keep your password secret. Anything done from your account is deemed done by you. Tell us right away if you think someone else is using your account.",
      ],
    },
    {
      heading: "3. What is not allowed",
      bullets: [
        "selling illegal, counterfeit, dangerous or misleading products;",
        "publishing false information about a product, price or delivery;",
        "using the service to scam, harass or collect data without the right to;",
        "trying to disrupt the service or access other stores' data.",
      ],
      paragraphs: ["If these rules are broken, {operator} may suspend the store or account concerned, after a warning except in urgent cases."],
    },
    {
      heading: "4. Merchant subscriptions",
      paragraphs: [
        "Opening a store is free. Paid plans (couriers, live tracking) are shown with their price in FCFA in the Subscription area. They are paid online by Orange Money or MTN MoMo and activated as soon as the payment is confirmed.",
        "A subscription runs until the end of the paid period. It is not refunded once activated, unless we made a mistake. When it ends, the store goes back to the free plan: nothing is deleted, but paid features are blocked.",
      ],
    },
    {
      heading: "5. Customer payments",
      paragraphs: [
        "Depending on the merchant's choices, the customer pays on delivery or online by Mobile Money. Online payments are processed by MeSomb, a payment provider. {app} never sees or stores your Mobile Money PIN. An order is confirmed only once MeSomb has validated the payment.",
        "An online payment is held by {operator} until receipt. Only the customer, from the phone that paid, can confirm receipt or request a refund; the merchant cannot mark an order paid online as delivered. After delivery, the customer has 48 hours to do so; without an answer within that time, the amount goes to the merchant. If the customer requests a refund, the merchant accepts or refuses it; if they disagree, {operator} decides. A refund granted before delivery cancels the order.",
        "The amount that goes to the merchant is added to their balance, which they withdraw whenever they like to their Orange Money or MTN number, from the minimum amount shown in their area. The operator's fees for each withdrawal are deducted from their balance.",
        "If an order paid online is cancelled, the customer is refunded automatically to the number that paid. An order not paid within the time shown is cancelled automatically and the stock is released.",
        "The payment provider's fees are deducted from the amount that goes to the merchant. For stores on the free plan, {operator} also takes a commission on each sale paid online; its rate is shown in the merchant's area.",
      ],
    },
    {
      heading: "6. Delivery and tracking",
      paragraphs: [
        "The customer receives a personal tracking link. Depending on the merchant's plan, it shows the delivery steps and, during the trip, the courier's position. A courier's location is shared only while they are on duty.",
      ],
    },
    {
      heading: "7. Availability and liability",
      paragraphs: [
        "We do our best to keep the service running at all times, without being able to guarantee it (maintenance, network, provider or phone outages). {operator} is not responsible for disputes between merchants, customers and couriers about products, prices or delivery, nor for indirect losses.",
      ],
    },
    {
      heading: "8. Stopping use",
      paragraphs: [
        "You can stop using the service at any time and ask for your account to be deleted. Information the law requires us to keep (for example payment records) is kept for as long as necessary.",
      ],
    },
    {
      heading: "9. Changes, governing law and contact",
      paragraphs: [
        "These terms may change; the update date is shown at the top of the page, and important changes are announced in the service. They are governed by Cameroonian law.",
        "Contact: {operator}, {city} — {contact}.",
      ],
    },
  ],
};

// ---------------------------------------------------------------------
// Politique de confidentialité
// ---------------------------------------------------------------------

const PRIVACY_FR: LegalDocument = {
  title: "Politique de confidentialité de {app}",
  updated: UPDATED.fr,
  intro:
    "Cette page explique quelles données {app} utilise, pourquoi, avec qui elles sont partagées et quels sont vos droits, conformément à la loi n° 2024/017 du 23 décembre 2024 relative à la protection des données à caractère personnel au Cameroun.",
  sections: [
    {
      heading: "1. Responsable",
      paragraphs: ["{operator}, {city}. Contact pour toute question sur vos données : {contact}."],
    },
    {
      heading: "2. Données utilisées",
      bullets: [
        "Commerçants et leur équipe : nom, téléphone, e-mail, mot de passe (chiffré), informations de la boutique, abonnements.",
        "Clients : nom, téléphone WhatsApp, adresse de livraison, position si vous choisissez de la partager, contenu des commandes.",
        "Livreurs : nom, téléphone, disponibilité et position GPS pendant le service uniquement.",
        "Paiements : montant, opérateur, numéro payeur et référence de transaction. Votre code Mobile Money n'est jamais demandé ni conservé.",
        "Données techniques : journaux de connexion et cookies nécessaires (session, langue). Aucun cookie publicitaire.",
      ],
    },
    {
      heading: "3. Pourquoi",
      bullets: [
        "prendre et préparer les commandes, et les livrer ;",
        "afficher le suivi du colis au client ;",
        "encaisser et vérifier les paiements, gérer les abonnements ;",
        "assurer la sécurité du service et répondre à vos demandes.",
      ],
      paragraphs: ["Ces traitements sont nécessaires au service que vous demandez. Vos données ne sont ni vendues ni utilisées pour de la publicité."],
    },
    {
      heading: "4. Qui y a accès",
      bullets: [
        "Le commerçant chez qui vous commandez voit votre commande et vos coordonnées. Les autres boutiques n'y ont pas accès.",
        "Le livreur chargé de la course voit le nom, le téléphone et l'adresse du destinataire.",
        "Nos prestataires techniques, uniquement pour faire fonctionner le service : Supabase (base de données, hébergée en Europe), Vercel (hébergement du site, serveurs aux États-Unis), MeSomb (paiements Mobile Money) et OpenStreetMap (fonds de carte).",
      ],
      paragraphs: [
        "Ces prestataires étant en partie situés hors du Cameroun, certaines données y sont transférées et traitées, avec leurs mesures de sécurité.",
      ],
    },
    {
      heading: "5. Durée de conservation",
      bullets: [
        "Compte et boutique : tant que le compte existe, puis suppression sur demande.",
        "Historique des positions GPS : 30 jours.",
        "Commandes et traces de paiement : le temps nécessaire aux obligations comptables et légales.",
      ],
    },
    {
      heading: "6. Vos droits",
      paragraphs: [
        "Vous pouvez demander l'accès à vos données, leur correction, leur suppression, ou vous opposer à un traitement, en écrivant à : {contact}. Nous répondons dans un délai raisonnable. Vous pouvez aussi saisir l'Autorité de protection des données à caractère personnel.",
        "Un client qui souhaite faire effacer une commande peut aussi s'adresser directement au commerçant concerné.",
      ],
    },
    {
      heading: "7. Sécurité",
      paragraphs: [
        "Les échanges sont chiffrés (HTTPS), les mots de passe sont stockés chiffrés et chaque boutique n'accède qu'à ses propres données. Le lien de suivi est personnel : ne le partagez qu'avec des personnes de confiance.",
      ],
    },
    {
      heading: "8. Modifications",
      paragraphs: ["Cette politique peut évoluer ; la date de mise à jour figure en haut de la page."],
    },
  ],
};

const PRIVACY_EN: LegalDocument = {
  title: "{app} privacy policy",
  updated: UPDATED.en,
  intro:
    "This page explains what data {app} uses, why, who it is shared with and what your rights are, in line with Cameroon's Law No. 2024/017 of 23 December 2024 on the protection of personal data.",
  sections: [
    { heading: "1. Controller", paragraphs: ["{operator}, {city}. Contact for any question about your data: {contact}."] },
    {
      heading: "2. Data used",
      bullets: [
        "Merchants and their staff: name, phone, email, password (encrypted), store information, subscriptions.",
        "Customers: name, WhatsApp number, delivery address, location if you choose to share it, order contents.",
        "Couriers: name, phone, availability and GPS location while on duty only.",
        "Payments: amount, operator, payer number and transaction reference. Your Mobile Money PIN is never asked for or stored.",
        "Technical data: connection logs and necessary cookies (session, language). No advertising cookies.",
      ],
    },
    {
      heading: "3. Why",
      bullets: [
        "taking, preparing and delivering orders;",
        "showing parcel tracking to the customer;",
        "collecting and checking payments, managing subscriptions;",
        "keeping the service secure and answering your requests.",
      ],
      paragraphs: ["This processing is needed for the service you ask for. Your data is not sold or used for advertising."],
    },
    {
      heading: "4. Who can access it",
      bullets: [
        "The merchant you order from sees your order and contact details. Other stores cannot see them.",
        "The courier assigned to the trip sees the recipient's name, phone and address.",
        "Our technical providers, only to run the service: Supabase (database, hosted in Europe), Vercel (site hosting, servers in the United States), MeSomb (Mobile Money payments) and OpenStreetMap (base maps).",
      ],
      paragraphs: ["As some of these providers are outside Cameroon, some data is transferred and processed there, under their security measures."],
    },
    {
      heading: "5. Retention",
      bullets: [
        "Account and store: as long as the account exists, then deleted on request.",
        "GPS location history: 30 days.",
        "Orders and payment records: as long as accounting and legal obligations require.",
      ],
    },
    {
      heading: "6. Your rights",
      paragraphs: [
        "You can ask to access, correct or delete your data, or object to processing, by writing to: {contact}. We reply within a reasonable time. You can also contact the Personal Data Protection Authority.",
        "A customer who wants an order erased can also contact the merchant concerned directly.",
      ],
    },
    {
      heading: "7. Security",
      paragraphs: [
        "Traffic is encrypted (HTTPS), passwords are stored encrypted and each store can only reach its own data. The tracking link is personal: only share it with people you trust.",
      ],
    },
    { heading: "8. Changes", paragraphs: ["This policy may change; the update date is shown at the top of the page."] },
  ],
};

export async function getLegalDocument(kind: "terms" | "privacy", locale: Locale): Promise<LegalDocument> {
  const info = await getLegalInfo();
  const source = kind === "terms" ? (locale === "en" ? TERMS_EN : TERMS_FR) : locale === "en" ? PRIVACY_EN : PRIVACY_FR;
  return render(source, vars(info, locale));
}
