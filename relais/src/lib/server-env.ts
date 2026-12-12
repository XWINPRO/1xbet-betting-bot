import "server-only";
import { createHash, createHmac } from "node:crypto";

const mesombApplicationKey = (process.env.MESOMB_APPLICATION_KEY ?? "").trim();
const mesombAccessKey = (process.env.MESOMB_ACCESS_KEY ?? "").trim();
const mesombSecretKey = (process.env.MESOMB_SECRET_KEY ?? "").trim();

/**
 * Secret partagé avec la base pour les fonctions de paiement server_*.
 * PAYMENTS_SERVER_SECRET s'il est défini ; sinon il est dérivé de la clé
 * secrète MeSomb, qui n'est jamais envoyée au navigateur. Son empreinte est
 * enregistrée en base depuis l'administration (« Connecter le paiement en
 * ligne ») : personne n'a à le manipuler.
 */
const paymentsServerSecret =
  (process.env.PAYMENTS_SERVER_SECRET ?? "").trim() ||
  (mesombSecretKey ? createHmac("sha256", mesombSecretKey).update("relais-payments-v1").digest("hex") : "");

/** Empreinte SHA-256 du secret serveur (ce que la base conserve). */
export function paymentsSecretHash() {
  return paymentsServerSecret ? createHash("sha256").update(paymentsServerSecret, "utf8").digest("hex") : "";
}

/** Configuration réservée au serveur (jamais envoyée au navigateur). */
export const serverEnv = {
  geocodingUrl: (process.env.GEOCODING_URL ?? "").replace(/\/$/, ""),
  geocodingContact: process.env.GEOCODING_CONTACT ?? "",
  routingUrl: (process.env.ROUTING_URL ?? "").replace(/\/$/, ""),
  whatsappToken: process.env.WHATSAPP_CLOUD_API_TOKEN ?? "",
  whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  /** MeSomb (Mobile Money) : clés de l'application (tableau de bord MeSomb › Applications). */
  mesombApplicationKey,
  mesombAccessKey,
  mesombSecretKey,
  /** Secret partagé avec la base pour les fonctions de paiement server_*. */
  paymentsServerSecret,
} as const;

/** Paiement Mobile Money en ligne actif (clés MeSomb + secret serveur présents). */
export const onlinePaymentsEnabled = Boolean(
  serverEnv.mesombApplicationKey && serverEnv.mesombAccessKey && serverEnv.mesombSecretKey && serverEnv.paymentsServerSecret.length >= 32,
);

/** Clés MeSomb partiellement saisies (pour guider l'administrateur). */
export const mesombKeysStatus = {
  application: Boolean(mesombApplicationKey),
  access: Boolean(mesombAccessKey),
  secret: Boolean(mesombSecretKey),
};

export const mapServices = {
  geocoding: Boolean(serverEnv.geocodingUrl),
  routing: Boolean(serverEnv.routingUrl),
};
