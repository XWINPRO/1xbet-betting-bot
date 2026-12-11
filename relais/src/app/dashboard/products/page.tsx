import { getI18n } from "@/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { ImageOff, Package, Plus } from "lucide-react";
import { getSiteUrl, getStoreContext } from "@/lib/auth";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PRODUCT_STATUS } from "@/lib/status";
import { publicAssetUrl } from "@/lib/storage";
import { pageNumber, sanitizeSearch } from "@/lib/search";
import { param } from "@/lib/utils";
import { EmptyState, Notice, PageContainer, PageHeader } from "@/components/ui/page";
import { CopyButton } from "@/components/ui/client-helpers";
import { WhatsAppButton } from "@/components/ui/whatsapp-button";
import { waMessages, whatsappShareUrl } from "@/lib/whatsapp";
import { Panel } from "@/components/ui/panel";
import { FilterTabs } from "@/components/ui/filter-tabs";
import { ParamSelect, SearchInput } from "@/components/ui/client-helpers";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { Button } from "@/components/ui/button";
import { ProductRowActions, ProductStatusToggle } from "@/components/products/product-row-actions";
import { CategoryManager } from "@/components/products/category-manager";
import type { ProductStatus } from "@/types/domain";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Produits") };
}
const PAGE_SIZE = 30;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ctx = await getStoreContext();
  if (!(ctx.can("products.view") || ctx.can("products.manage") || ctx.can("orders.create"))) redirect("/dashboard?denied=1");
  const canManage = ctx.can("products.manage");
  const i18n = await getI18n();
  const { t, f } = i18n;
  const supabase = await createSupabaseServerClient();
  const tab = param(sp.tab) ?? "all";
  const q = sanitizeSearch(param(sp.q));
  const category = param(sp.category);
  const page = pageNumber(param(sp.page));

  let query = supabase
    .from("products")
    .select("id, name, price, promo_price, status, track_stock, stock, images, sku, category_id, product_categories(name), variants, share_code, sale_mode, preorder_eta", { count: "exact" })
    .eq("store_id", ctx.storeId)
    .order("updated_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (tab === "active" || tab === "inactive" || tab === "archived") query = query.eq("status", tab as ProductStatus);
  else query = query.neq("status", "archived");
  if (tab === "out") query = query.eq("track_stock", true).lte("stock", 0);
  if (q) query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%`);
  if (category === "none") query = query.is("category_id", null);
  else if (category) query = query.eq("category_id", category);

  const [{ data: products, count, error }, { data: categories }, { data: allForCounts }] = await Promise.all([
    query,
    supabase.from("product_categories").select("id, name").eq("store_id", ctx.storeId).order("position"),
    supabase.from("products").select("category_id").eq("store_id", ctx.storeId),
  ]);
  if (error) throw error;
  const site = await getSiteUrl();
  const linkBase = ctx.store.is_published ? `${site}/p/` : null;
  const hasAny = (allForCounts?.length ?? 0) > 0;

  // Lien de tout le catalogue + message prêt à coller (un lien par article en vente).
  const CATALOG_MAX = 25;
  const catalogUrl = ctx.store.is_published && ctx.store.slug ? `${site}/shop/${ctx.store.slug}` : null;
  let catalogText = "";
  if (catalogUrl && linkBase) {
    const { data: forSale, count: forSaleCount } = await supabase
      .from("products")
      .select("name, price, promo_price, share_code, sale_mode, track_stock, stock", { count: "exact" })
      .eq("store_id", ctx.storeId)
      .eq("status", "active")
      .order("updated_at", { ascending: false })
      .limit(CATALOG_MAX);
    const items = (forSale ?? [])
      .filter((p) => p.share_code && !(p.track_stock && (p.stock ?? 0) <= 0 && p.sale_mode !== "preorder"))
      .map((p) => ({ name: p.name, price: p.promo_price ?? p.price, url: `${linkBase}${p.share_code}`, preorder: p.sale_mode === "preorder" }));
    catalogText = waMessages(i18n).catalogPost({
      storeName: ctx.store.name,
      catalogUrl,
      currency: ctx.store.currency,
      items,
      more: Math.max(0, (forSaleCount ?? 0) - (forSale?.length ?? 0)),
    });
  }

  const href = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams();
    const base: Record<string, string | undefined> = { tab: tab === "all" ? undefined : tab, q: q ?? undefined, category };
    for (const [k, val] of Object.entries({ ...base, ...patch })) if (val) params.set(k, val);
    const s = params.toString();
    return `/dashboard/products${s ? `?${s}` : ""}`;
  };

  return (
    <PageContainer>
      <PageHeader
        title={t("Produits")}
        description={t("Votre catalogue, affiché sur la boutique en ligne et utilisé pour la saisie des commandes.")}
        actions={
          canManage ? (
            <>
              <CategoryManager categories={(categories ?? []).map((c) => ({ ...c, count: allForCounts?.filter((p) => p.category_id === c.id).length ?? 0 }))} />
              <Button asChild variant="primary">
                <Link href="/dashboard/products/new">
                  <Plus /> {t("Ajouter un produit")}
                </Link>
              </Button>
            </>
          ) : null
        }
      />
      {hasAny ? (
        catalogUrl ? (
          <Panel className="mb-5 p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-ink">{t("Lien de tout votre catalogue")}</p>
                <p className="mt-0.5 text-[12.5px] text-ink-3">
                  {t("Vos clients voient tous vos articles et commandent seuls. Chaque article a aussi son propre lien : bouton ⋯ sur sa ligne, ou sa fiche.")}
                </p>
                <p className="mt-2 truncate font-mono text-xs text-ink-2">{catalogUrl}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <CopyButton value={catalogUrl} label={t("Copier le lien")} />
                <CopyButton value={catalogText} label={t("Copier pour mon groupe")} variant="primary" />
                <WhatsAppButton size="sm" label={t("Partager sur WhatsApp")} href={whatsappShareUrl(catalogText)} />
              </div>
            </div>
          </Panel>
        ) : (
          <Notice tone="warning" title={t("Boutique non publiée")} className="mb-5">
            {t("Publiez votre boutique dans « Boutique en ligne » pour obtenir le lien de votre catalogue et celui de chaque article.")}
          </Notice>
        )
      ) : null}
      <Panel>
        <div className="flex flex-col gap-3 border-b border-line px-5 pt-2 lg:flex-row lg:items-end lg:justify-between">
          <FilterTabs
            active={tab}
            items={[
              { key: "all", label: t("Tous"), href: href({ tab: null, page: null }) },
              { key: "active", label: t("En vente"), href: href({ tab: "active", page: null }) },
              { key: "inactive", label: t("Masqués"), href: href({ tab: "inactive", page: null }) },
              { key: "out", label: t("En rupture"), href: href({ tab: "out", page: null }) },
              { key: "archived", label: t("Archivés"), href: href({ tab: "archived", page: null }) },
            ]}
          />
          <div className="flex gap-2 pb-2.5">
            <ParamSelect
              param="category"
              label={t("Catégorie")}
              options={[{ value: "", label: t("Toutes catégories") }, { value: "none", label: t("Sans catégorie") }, ...(categories ?? []).map((c) => ({ value: c.id, label: c.name }))]}
            />
            <SearchInput placeholder={t("Nom ou SKU")} />
          </div>
        </div>
        {!products?.length ? (
          <EmptyState
            icon={<Package />}
            title={hasAny ? t("Aucun produit ne correspond") : t("Votre catalogue est vide")}
            description={hasAny ? t("Modifiez la recherche ou les filtres.") : t("Ajoutez vos produits avec photos, prix et stock : ils apparaîtront sur votre boutique en ligne.")}
            action={
              !hasAny && canManage ? (
                <Button asChild variant="primary">
                  <Link href="/dashboard/products/new">{t("Ajouter un produit")}</Link>
                </Button>
              ) : null
            }
          />
        ) : (
          <>
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <TH>{t("Produit")}</TH>
                    <TH className="hidden md:table-cell">{t("Catégorie")}</TH>
                    <TH align="right">{t("Prix")}</TH>
                    <TH align="right" className="hidden sm:table-cell">{t("Stock")}</TH>
                    <TH>{t("Statut")}</TH>
                    <TH className="w-10" />
                  </tr>
                </THead>
                <tbody>
                  {products.map((p) => {
                    const img = publicAssetUrl(p.images?.[0]);
                    const shareUrl = linkBase && p.status === "active" ? `${linkBase}${p.share_code}` : null;
                    const variantsCount = Array.isArray(p.variants) ? p.variants.length : 0;
                    return (
                      <TR key={p.id}>
                        <TD>
                          <div className="flex items-center gap-3">
                            <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-subtle">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              {img ? <img src={img} alt="" className="size-full object-cover" loading="lazy" /> : <ImageOff className="size-4 text-ink-4" />}
                            </div>
                            <div className="min-w-0">
                              {canManage ? (
                                <Link href={`/dashboard/products/${p.id}`} className="block truncate font-medium text-ink hover:text-accent">
                                  {p.name}
                                </Link>
                              ) : (
                                <span className="block truncate font-medium">{p.name}</span>
                              )}
                              <span className="text-xs text-ink-3">
                                {p.sku ? `SKU ${p.sku}` : ""}
                                {p.sku && variantsCount ? " · " : ""}
                                {variantsCount ? `${variantsCount} variante(s)` : ""}
                                {p.sale_mode === "preorder" ? <span className="ml-1 rounded-xs bg-warning-soft px-1 py-px text-[11px] font-medium text-warning-ink">{t("Précommande")}</span> : null}
                              </span>
                            </div>
                          </div>
                        </TD>
                        <TD className="hidden text-ink-2 md:table-cell">{p.product_categories?.name ?? <span className="text-ink-4">—</span>}</TD>
                        <TD align="right">
                          {p.promo_price !== null ? (
                            <>
                              <span className="font-medium">{f.money(p.promo_price, ctx.store.currency)}</span>
                              <span className="block text-xs text-ink-4 line-through">{f.money(p.price, ctx.store.currency)}</span>
                            </>
                          ) : (
                            <span className="font-medium">{f.money(p.price, ctx.store.currency)}</span>
                          )}
                        </TD>
                        <TD align="right" className="hidden sm:table-cell">
                          {p.track_stock ? <span className={(p.stock ?? 0) <= 0 ? "font-medium text-danger-ink" : (p.stock ?? 0) <= 3 ? "text-warning-ink" : ""}>{p.stock ?? 0}</span> : <span className="text-ink-4">{t("Non suivi")}</span>}
                        </TD>
                        <TD>
                          <div className="flex items-center gap-2.5">
                            {canManage && p.status !== "archived" ? <ProductStatusToggle id={p.id} status={p.status} /> : null}
                            <StatusBadge map={PRODUCT_STATUS} value={p.status} />
                          </div>
                        </TD>
                        <TD>
                          <ProductRowActions
                            id={p.id}
                            status={p.status}
                            canManage={canManage}
                            shareUrl={shareUrl}
                            shareText={
                              shareUrl
                                ? waMessages(i18n).groupPost({
                                    productName: p.name,
                                    price: p.promo_price ?? p.price,
                                    currency: ctx.store.currency,
                                    url: shareUrl,
                                    stock: p.track_stock ? p.stock : null,
                                    preorderEta: p.sale_mode === "preorder" ? p.preorder_eta : null,
                                  })
                                : ""
                            }
                          />
                        </TD>
                      </TR>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
            <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={(n) => href({ page: String(n) })} />
          </>
        )}
      </Panel>
    </PageContainer>
  );
}
