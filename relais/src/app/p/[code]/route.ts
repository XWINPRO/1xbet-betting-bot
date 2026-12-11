import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Lien court d'un article, partagé dans les groupes WhatsApp :
 *   /p/K7M2QXA → /shop/<boutique>?p=<article>
 * La page boutique ouvre la fiche de l'article et sert l'aperçu (photo, prix).
 */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = code.trim().toUpperCase();
  const url = new URL(request.url);
  if (!/^[A-Z0-9]{4,12}$/.test(clean)) return NextResponse.redirect(new URL("/", url), 307);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("products")
    .select("id, status, stores!inner(slug, is_published, status)")
    .eq("share_code", clean)
    .maybeSingle();
  const store = data?.stores as { slug: string; is_published: boolean; status: string } | null | undefined;
  if (!data || !store || !store.is_published || store.status !== "active") {
    return NextResponse.redirect(new URL("/", url), 307);
  }
  const target = new URL(`/shop/${store.slug}`, url);
  if (data.status === "active") target.searchParams.set("p", data.id);
  return NextResponse.redirect(target, 307);
}
