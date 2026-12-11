import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function safeNext(next: string | null) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/home";
  return next;
}

/** Retour des liens e-mail (confirmation, réinitialisation) — flux PKCE. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));
  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  } else if (!url.searchParams.get("error")) {
    // Liens en flux implicite (inscription, réinitialisation) : la session
    // est dans le fragment (#access_token=…), invisible du serveur. Le
    // navigateur conserve le fragment lors de la redirection ; la page
    // d'arrivée l'installe elle-même.
    if (next === "/reset-password") return NextResponse.redirect(new URL(next, url.origin));
    const finish = new URL("/email-confirmed", url.origin);
    finish.searchParams.set("next", next);
    return NextResponse.redirect(finish);
  }
  return NextResponse.redirect(new URL("/login?error=link", url.origin));
}
