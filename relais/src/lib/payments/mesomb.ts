import "server-only";

import { PaymentOperation, RandomGenerator } from "@hachther/mesomb";
import { serverEnv } from "@/lib/server-env";
import type { PaymentMethod } from "@/types/domain";

/**
 * Client MeSomb (Mobile Money Cameroun : MTN MoMo, Orange Money).
 *
 * - Encaissement (« collect ») en mode asynchrone : MeSomb envoie la demande
 *   de validation sur le téléphone du client et répond aussitôt ; l'état est
 *   ensuite relu avec notre propre référence (en-tête X-MeSomb-TrxID).
 * - Versement (« deposit ») vers le numéro d'un vendeur ou d'un client.
 *
 * Aucun paiement n'est confirmé sur la foi d'un message reçu : l'état est
 * toujours relu chez MeSomb.
 */
export type MesombService = "MTN" | "ORANGE";
export type RemoteStatus = "succeeded" | "failed" | "pending";
export type RemoteTransaction = {
  status: RemoteStatus;
  pk: string | null;
  amount: number | null;
  fees: number | null;
};

let client: PaymentOperation | null = null;
function api() {
  if (!client) {
    client = new PaymentOperation({
      applicationKey: serverEnv.mesombApplicationKey,
      accessKey: serverEnv.mesombAccessKey,
      secretKey: serverEnv.mesombSecretKey,
      language: "fr",
      timeout: 25_000,
    });
  }
  return client;
}

export function serviceFor(method: PaymentMethod | string): MesombService | null {
  if (method === "mtn_momo" || method === "MTN") return "MTN";
  if (method === "orange_money" || method === "ORANGE") return "ORANGE";
  return null;
}

/** Numéro au format attendu par MeSomb : 9 chiffres, sans indicatif (6XXXXXXXX). */
export function localNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^237(?=6\d{8}$)/, "");
  return /^6\d{8}$/.test(digits) ? digits : null;
}

function toStatus(value: unknown): RemoteStatus {
  const s = String(value ?? "").toUpperCase();
  if (s === "SUCCESS") return "succeeded";
  if (s === "FAILED" || s === "FAIL" || s === "ERROR" || s === "CANCELLED" || s === "CANCELED") return "failed";
  return "pending";
}

function num(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 300) || error.name;
  return String(error).slice(0, 300);
}

type SdkTransaction = { pk?: string; status?: string; amount?: number; fees?: number; trxamount?: number };

/** Montant payé par le client : le plus grand des deux montants renvoyés (avec ou sans frais). */
function paidAmount(tx: SdkTransaction | null | undefined): number | null {
  const values = [num(tx?.amount), num(tx?.trxamount)].filter((v): v is number => v !== null);
  return values.length ? Math.max(...values) : null;
}
type SdkResponse = { success?: boolean; status?: string; message?: string; transaction?: SdkTransaction | null };

function fromResponse(res: SdkResponse): RemoteTransaction & { message: string | null } {
  const tx = res.transaction ?? null;
  return {
    status: toStatus(res.status ?? tx?.status),
    pk: tx?.pk ?? null,
    amount: paidAmount(tx),
    fees: num(tx?.fees),
    message: res.message ?? null,
  };
}

/**
 * Demande de paiement envoyée sur le téléphone du client. Les frais MeSomb
 * sont pris sur le montant reçu (le client paie exactement le prix affiché).
 */
export async function collect(input: {
  amount: number;
  method: PaymentMethod;
  payer: string;
  reference: string;
  description?: string;
}): Promise<{ ok: true; remote: RemoteTransaction } | { ok: false; error: string }> {
  const service = serviceFor(input.method);
  const payer = localNumber(input.payer);
  if (!service || !payer) return { ok: false, error: "invalid_phone" };
  try {
    const res = (await api().makeCollect({
      amount: Math.round(input.amount),
      service,
      payer,
      nonce: RandomGenerator.nonce(),
      trxID: input.reference,
      fees: true,
      mode: "asynchronous",
      extra: { reference: input.reference, ...(input.description ? { message: input.description.slice(0, 100) } : {}) },
    } as never)) as unknown as SdkResponse;
    const r = fromResponse(res);
    if (res.success === false && r.status !== "pending") return { ok: false, error: r.message ?? "payment_failed" };
    return { ok: true, remote: r };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}

/** Versement sur un numéro Mobile Money (vendeur ou remboursement d'un client). */
export async function deposit(input: {
  amount: number;
  service: MesombService;
  receiver: string;
  reference: string;
}): Promise<
  | { ok: true; remote: RemoteTransaction & { message: string | null } }
  | { ok: false; error: string; /** true : MeSomb a refusé la demande, rien n'a été envoyé. */ definite: boolean }
> {
  const receiver = localNumber(input.receiver);
  if (!receiver) return { ok: false, error: "Numéro de réception invalide", definite: true };
  try {
    const res = (await api().makeDeposit({
      amount: Math.round(input.amount),
      service: input.service,
      receiver,
      nonce: RandomGenerator.nonce(),
      trxID: input.reference,
      extra: { reference: input.reference },
    } as never)) as unknown as SdkResponse;
    const r = fromResponse(res);
    if (res.success === false && r.status !== "pending") return { ok: false, error: r.message ?? "Versement refusé", definite: true };
    return { ok: true, remote: r };
  } catch (error) {
    // Refus explicite de MeSomb : rien n'est parti. Sinon (délai dépassé, erreur
    // serveur) l'issue est inconnue : on vérifiera avant de renvoyer quoi que ce soit.
    const name = error instanceof Error ? error.name : "";
    const definite = ["InvalidClientRequestError", "PermissionDeniedError", "ServiceNotFoundError"].includes(name);
    return { ok: false, error: errorText(error), definite };
  }
}

/**
 * Relit chez MeSomb une transaction à partir de NOTRE référence.
 * - undefined : MeSomb n'a pas pu être interrogé (on réessaiera plus tard) ;
 * - null : MeSomb ne connaît pas cette référence.
 */
export async function lookup(reference: string): Promise<RemoteTransaction | null | undefined> {
  if (!reference) return null;
  try {
    const txs = (await api().checkTransactions([reference], "EXTERNAL")) as unknown as SdkTransaction[];
    const tx = (txs ?? [])[0];
    if (!tx) return null;
    return { status: toStatus(tx.status), pk: tx.pk ?? null, amount: paidAmount(tx), fees: num(tx.fees) };
  } catch {
    return undefined;
  }
}
