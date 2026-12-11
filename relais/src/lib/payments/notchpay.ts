import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/server-env";
import type { PaymentMethod } from "@/types/domain";

/**
 * Client Notch Pay (https://developer.notchpay.co).
 *
 * - POST /payments            : crée le paiement (notre référence PAY-… dans `reference`)
 * - POST /payments/{ref}      : déclenche la demande Mobile Money sur le téléphone du client
 * - GET  /payments/{ref}      : état réel du paiement (seule source de vérité)
 *
 * La forme exacte des réponses varie selon les versions de l'API : les
 * lectures ci-dessous acceptent les deux formes documentées
 * (`transaction.{…}` et `payment.{…}`).
 */
const API = "https://api.notchpay.co";

export type NotchStatus = "complete" | "failed" | "pending";

export const CHANNELS: Partial<Record<PaymentMethod, string>> = {
  mtn_momo: "cm.mtn",
  orange_money: "cm.orange",
};

type Json = Record<string, unknown>;

function obj(v: unknown): Json | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null;
}

/** Bloc qui décrit le paiement dans une réponse Notch Pay. */
function paymentBlock(json: Json | null): Json | null {
  if (!json) return null;
  return obj(json.transaction) ?? obj(json.payment) ?? obj(obj(json.data)?.transaction) ?? obj(obj(json.data)?.payment) ?? obj(json.data);
}

export function notchReference(json: Json | null): string | null {
  const block = paymentBlock(json);
  return str(block?.reference) ?? (typeof json?.transaction === "string" ? str(json.transaction) : null) ?? str(json?.reference);
}

export function normalizeStatus(raw: unknown): NotchStatus {
  const s = String(raw ?? "").toLowerCase();
  if (["complete", "completed", "success", "successful", "paid"].includes(s)) return "complete";
  if (["failed", "canceled", "cancelled", "expired", "rejected", "declined", "abandoned"].includes(s)) return "failed";
  return "pending";
}

async function call(path: string, init?: { method?: string; body?: unknown }) {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: serverEnv.notchpayPublicKey,
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  let json: Json | null = null;
  try {
    json = obj(await res.json());
  } catch {
    json = null;
  }
  return { ok: res.ok, status: res.status, json };
}

export async function createPayment(input: {
  amount: number;
  currency: string;
  reference: string;
  phone: string;
  name: string;
  description: string;
  callback: string;
  method: PaymentMethod;
}): Promise<{ reference: string | null; authorizationUrl: string | null; error: string | null }> {
  const channel = CHANNELS[input.method];
  const res = await call("/payments", {
    method: "POST",
    body: {
      amount: Math.round(input.amount),
      currency: input.currency,
      reference: input.reference,
      phone: input.phone,
      customer: { name: input.name, phone: input.phone },
      description: input.description.slice(0, 250),
      callback: input.callback,
      locked_currency: input.currency,
      locked_country: "CM",
      ...(channel ? { locked_channel: channel } : {}),
    },
  });
  const authorizationUrl = str(res.json?.authorization_url) ?? str(obj(res.json?.data)?.authorization_url);
  if (!res.ok) return { reference: null, authorizationUrl: null, error: str(res.json?.message) ?? `HTTP ${res.status}` };
  return { reference: notchReference(res.json), authorizationUrl, error: null };
}

/** Envoie la demande de paiement (USSD / notification) sur le téléphone du client. */
export async function chargeMobileMoney(reference: string, method: PaymentMethod, phone: string): Promise<{ ok: boolean; message: string | null }> {
  const channel = CHANNELS[method];
  if (!channel) return { ok: false, message: "unsupported_channel" };
  const res = await call(`/payments/${encodeURIComponent(reference)}`, {
    method: "POST",
    body: { channel, data: { phone } },
  });
  return { ok: res.ok, message: str(res.json?.message) };
}

export async function retrievePayment(reference: string): Promise<{ found: boolean; status: NotchStatus; amount: number | null; reference: string | null }> {
  const res = await call(`/payments/${encodeURIComponent(reference)}`);
  if (!res.ok) return { found: false, status: "pending", amount: null, reference: null };
  const block = paymentBlock(res.json);
  const amount = Number(block?.amount);
  return {
    found: Boolean(block),
    status: normalizeStatus(block?.status),
    amount: Number.isFinite(amount) && amount > 0 ? amount : null,
    reference: notchReference(res.json),
  };
}

/** Vérifie la signature HMAC-SHA256 (hexadécimal) du corps brut d'un webhook. */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!serverEnv.notchpayWebhookHash || !signature) return false;
  const expected = createHmac("sha256", serverEnv.notchpayWebhookHash).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature.trim().toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Références candidates dans un événement webhook (la nôtre ou celle de Notch Pay). */
export function webhookReferences(event: Json | null): string[] {
  const data = obj(event?.data) ?? event;
  const nested = paymentBlock(data);
  const refs = [
    str(data?.merchant_reference),
    str(data?.reference),
    str(data?.trxref),
    str(nested?.merchant_reference),
    str(nested?.reference),
    str(data?.id),
  ].filter((r): r is string => Boolean(r) && r!.length <= 120);
  return [...new Set(refs)];
}
