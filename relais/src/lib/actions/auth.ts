"use server";

import { msg } from "@/i18n/msg";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/auth";
import { loginSchema, passwordSchema, signupSchema } from "@/lib/validation/schemas";
import { fail, toUserMessage, zodFieldErrors, type ActionResult } from "@/lib/errors";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/** N'autorise que des redirections internes. */
function safeNext(next: string | null | undefined, fallback = "/home") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

/**
 * Client Supabase en flux « implicite » (et non PKCE) pour les actions qui
 * envoient un lien par e-mail : le lien doit marcher sur n'importe quel
 * appareil (souvent le téléphone, ou le navigateur intégré de l'application
 * de messagerie), pas seulement dans le navigateur où la demande a été faite.
 * La session arrive alors dans le fragment de l'URL (#access_token=…) et la
 * page d'arrivée l'installe elle-même.
 */
function implicitAuthClient() {
  return createClient(env.supabaseUrl, env.supabaseKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Lien de retour des e-mails de confirmation d'inscription. */
function confirmationRedirect(site: string, target: string) {
  return `${site}/auth/callback?next=${encodeURIComponent(target)}`;
}

export async function signInAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(msg("Vérifiez les champs."), zodFieldErrors(parsed.error.issues));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) {
    // Adresse pas encore confirmée : le formulaire propose de renvoyer le lien.
    if (error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message)) {
      return fail(toUserMessage({ message: "Email not confirmed" }), { unconfirmed: parsed.data.email });
    }
    return fail(toUserMessage(error, msg("Connexion impossible.")));
  }
  redirect(safeNext(parsed.data.next));
}

export async function signUpAction(_prev: ActionResult<{ email: string }> | null, formData: FormData): Promise<ActionResult<{ email: string }>> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(msg("Vérifiez les champs."), zodFieldErrors(parsed.error.issues));
  const { email, password, full_name, phone } = parsed.data;
  // Inscription réservée aux commerçants ; les livreurs et employés
  // arrivent par le lien d'invitation (next = /invite/…).
  const target = safeNext(parsed.data.next, "/onboarding");
  const site = await getSiteUrl();
  const { data, error } = await implicitAuthClient().auth.signUp({
    email,
    password,
    options: {
      data: { full_name, phone },
      emailRedirectTo: confirmationRedirect(site, target),
    },
  });
  if (error) return fail(toUserMessage(error, msg("Inscription impossible.")));
  // Confirmation e-mail désactivée : la session est ouverte immédiatement ;
  // on l'enregistre dans les cookies de ce navigateur.
  if (data.session) {
    const supabase = await createSupabaseServerClient();
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
    if (sessionError) redirect(`/login?next=${encodeURIComponent(target)}`);
    redirect(target);
  }
  return { ok: true, data: { email }, message: "confirm_email" };
}

/** Renvoie l'e-mail de confirmation d'inscription (lien expiré ou perdu). */
export async function resendConfirmationAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ email: z.email(msg("Adresse e-mail invalide")).trim().toLowerCase(), next: z.string().optional() })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(msg("Adresse e-mail invalide."), zodFieldErrors(parsed.error.issues));
  const site = await getSiteUrl();
  const target = safeNext(parsed.data.next, "/onboarding");
  const { error } = await implicitAuthClient().auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: confirmationRedirect(site, target) },
  });
  // Réponse identique que le compte existe ou non (pas d'énumération).
  if (error && /rate limit|security purposes/i.test(error.message)) {
    return fail(msg("Trop de demandes. Patientez une minute avant de redemander un lien."));
  }
  return { ok: true, data: null, message: "sent" };
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordResetAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ email: z.email(msg("Adresse e-mail invalide")).trim().toLowerCase() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(msg("Adresse e-mail invalide."), zodFieldErrors(parsed.error.issues));
  const site = await getSiteUrl();
  // Flux implicite (voir implicitAuthClient) : la page /reset-password
  // installe la session reçue dans le fragment de l'URL.
  const { error } = await implicitAuthClient().auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${site}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
  });
  // Réponse identique que le compte existe ou non (pas d'énumération).
  if (error && /rate limit/i.test(error.message)) return fail(toUserMessage(error));
  return { ok: true, data: null, message: "sent" };
}

export async function updatePasswordAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail(msg("Vérifiez les champs."), zodFieldErrors(parsed.error.issues));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail(toUserMessage(error, msg("Mise à jour impossible. Le lien a peut-être expiré.")));
  redirect("/home");
}
