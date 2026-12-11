"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { updatePasswordAction } from "@/lib/actions/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/page";
import { SubmitButton } from "@/components/ui/client-helpers";

type LinkState = "checking" | "ready" | "invalid";

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const [state, action] = useActionState(updatePasswordAction, null);
  const [link, setLink] = useState<LinkState>("checking");
  const fe = state && !state.ok ? state.fieldErrors : undefined;

  // Le lien de réinitialisation (flux implicite) apporte la session dans le
  // fragment de l'URL : on l'installe dans les cookies, puis on efface le
  // fragment pour ne pas laisser les jetons dans l'historique.
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
    if (hash.get("error") || hash.get("error_code")) {
      setLink("invalid");
      return;
    }
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (!accessToken || !refreshToken) {
      // Pas de jetons : session déjà ouverte (ancien flux) ou page ouverte à la main.
      setLink("ready");
      return;
    }
    getSupabaseBrowserClient()
      .auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => setLink(error ? "invalid" : "ready"))
      .catch(() => setLink("invalid"));
  }, []);

  if (link === "invalid") {
    return (
      <>
        <h1 className="text-xl font-semibold tracking-[-0.01em]">{t("Lien expiré")}</h1>
        <p className="mt-1 mb-7 text-[13.5px] text-ink-3">
          {t("Ce lien a déjà servi ou a expiré. Demandez-en un nouveau : seul le dernier lien reçu fonctionne.")}
        </p>
        <Link href="/forgot-password" className="text-[13.5px] font-medium text-ink underline underline-offset-4">
          {t("Recevoir un nouveau lien")}
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="text-xl font-semibold tracking-[-0.01em]">{t("Nouveau mot de passe")}</h1>
      <p className="mt-1 mb-7 text-[13.5px] text-ink-3">{t("Choisissez un mot de passe d'au moins 8 caractères.")}</p>
      <form action={action} className="flex flex-col gap-4">
        {state && !state.ok ? <Notice tone="danger">{t(state.error)}</Notice> : null}
        <Field label={t("Nouveau mot de passe")} htmlFor="password" error={fe?.password}>
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label={t("Confirmation")} htmlFor="confirm" error={fe?.confirm}>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
        </Field>
        <SubmitButton variant="primary" size="lg" block disabled={link === "checking"}>
          {t("Enregistrer")}
        </SubmitButton>
      </form>
    </>
  );
}
