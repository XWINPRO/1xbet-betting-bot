import "server-only";

/** Configuration réservée au serveur (jamais envoyée au navigateur). */
export const serverEnv = {
  geocodingUrl: (process.env.GEOCODING_URL ?? "").replace(/\/$/, ""),
  geocodingContact: process.env.GEOCODING_CONTACT ?? "",
  routingUrl: (process.env.ROUTING_URL ?? "").replace(/\/$/, ""),
  whatsappToken: process.env.WHATSAPP_CLOUD_API_TOKEN ?? "",
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  /** Notch Pay (Mobile Money) : clé publique pk_… (pk_test_… en mode test). */
  notchpayPublicKey: (process.env.NOTCHPAY_PUBLIC_KEY ?? "").trim(),
  /** Notch Pay : « Hash » du webhook, pour vérifier la signature x-notch-signature. */
  notchpayWebhookHash: (process.env.NOTCHPAY_WEBHOOK_HASH ?? "").trim(),
  /** Secret partagé avec la base pour les fonctions de paiement server_*. */
  paymentsServerSecret: (process.env.PAYMENTS_SERVER_SECRET ?? "").trim(),
} as const;

/** Paiement Mobile Money en ligne actif (clé Notch Pay + secret serveur présents). */
export const onlinePaymentsEnabled = Boolean(serverEnv.notchpayPublicKey && serverEnv.paymentsServerSecret.length >= 32);

export const mapServices = {
  geocoding: Boolean(serverEnv.geocodingUrl),
  routing: Boolean(serverEnv.routingUrl),
};
