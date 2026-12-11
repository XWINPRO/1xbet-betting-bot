"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

function safeNext(next: string | null) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/home";
  return next;
}

/**
 * Arrivée du lien de confirmation d'inscription (flux implicite) : la session
 * est dans le fragment de l'URL. On l'installe dans les cookies, on efface le
 * fragment, puis on envoie l'utilisateur vers la suite de son parcours.
 */
export default function EmailConfirmedPage() {
  const { t } = useI18n();
  const [invalid, setInvalid] = useState(false);
  const [next, setNext] = useState("/home");

  useEffect(() => {
    const target = safeNext(new URLSearchParams(window.location.search).get("next"));
    setNext(target);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (hash.get("error") || hash.get("error_code")) {
      setInvalid(true);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    const done = (ok: boolean) => (ok ? window.location.replace(target) : setInvalid(true));
    if (accessToken && refreshToken) {
      supabase.auth
        .setSession({ access_token: accessToken, refresh_token: refreshToken })
        .then(({ error }) => done(!error))
        .catch(() => done(false));
    } else {
      // Pas de jetons : page rouverte, ou session déjà ouverte.
      supabase.auth
        .getSession()
        .then(({ data }) => done(Boolean(data.session)))
        .catch(() => done(false));
    }
  }, []);

  if (invalid) {
    return (
      <>
        <h1 className="text-xl font-semibold tracking-[-0.01em]">{t("Lien expiré")}</h1>
        <p className="mt-1 mb-7 text-[13.5px] text-ink-3">
          {t("Ce lien de confirmation a déjà servi ou a expiré. Connectez-vous : si votre adresse n'est pas encore confirmée, vous pourrez recevoir un nouveau lien.")}
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(next)}`}
          className="text-[13.5px] font-medium text-ink underline underline-offset-4"
        >
          {t("Se connecter")}
        </Link>
      </>
    );
  }

  return (
    <div className="flex items-center gap-2.5 text-[13.5px] text-ink-3">
      <Loader2 className="size-4 animate-spin" />
      {t("Adresse confirmée. Ouverture de votre compte…")}
    </div>
  );
}
