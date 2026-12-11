import { getI18n } from "@/i18n/server";
import type { Metadata } from "next";
import { requireStorePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { ProductForm } from "@/components/products/product-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("Nouveau produit") };
}

export default async function NewProductPage() {
  const ctx = await requireStorePermission("products.manage");
  const { t } = await getI18n();
  const supabase = await createSupabaseServerClient();
  const { data: categories } = await supabase.from("product_categories").select("id, name").eq("store_id", ctx.storeId).order("position");
  return (
    <PageContainer>
      <PageHeader title={t("Nouveau produit")} back={{ href: "/dashboard/products", label: t("Produits") }} />
      <ProductForm
        storeId={ctx.storeId}
        productId={null}
        categories={categories ?? []}
        initial={{ name: "", description: "", price: "", promo_price: "", category_id: "", sku: "", track_stock: false, stock: "", status: "active", images: [], variants: [], sale_mode: "in_stock", preorder_eta: "" }}
      />
    </PageContainer>
  );
}
