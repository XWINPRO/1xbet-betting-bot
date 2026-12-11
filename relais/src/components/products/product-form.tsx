"use client";

import { useI18n } from "@/i18n/client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, MessageCircle, PackageCheck, Plus, Trash2 } from "lucide-react";
import { createCategoryAction, deleteProductAction, markPreorderArrivedAction, saveProductAction } from "@/lib/actions/products";
import { ImageListUploader } from "@/components/ui/image-uploader";
import { Field, FormSection } from "@/components/ui/field";
import { Input, InputGroup, NativeSelect, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Panel } from "@/components/ui/panel";
import { Notice } from "@/components/ui/page";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { whatsappShareUrl, waMessages } from "@/lib/whatsapp";
import type { ProductStatus, ProductVariant } from "@/types/domain";

export type ProductFormValue = {
  name: string;
  description: string;
  price: string;
  promo_price: string;
  category_id: string;
  sku: string;
  track_stock: boolean;
  stock: string;
  status: ProductStatus;
  images: string[];
  variants: ProductVariant[];
  sale_mode: "in_stock" | "preorder";
  preorder_eta: string;
};

export type ProductShare = { url: string; published: boolean; storeName: string; currency: string };

export function ProductForm({
  storeId,
  productId,
  initial,
  categories: initialCategories,
  share,
}: {
  storeId: string;
  productId: string | null;
  initial: ProductFormValue;
  categories: { id: string; name: string }[];
  share?: ProductShare;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const router = useRouter();
  const [v, setV] = React.useState(initial);
  const [categories, setCategories] = React.useState(initialCategories);
  const [newCategory, setNewCategory] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [arrivedOpen, setArrivedOpen] = React.useState(false);
  const [arrivedNote, setArrivedNote] = React.useState("");
  const [arrivedPending, setArrivedPending] = React.useState(false);
  const groupPost = share
    ? waMessages(i18n).groupPost({
        productName: initial.name,
        price: Number(initial.promo_price || initial.price) || 0,
        currency: share.currency,
        url: share.url,
        stock: initial.track_stock && initial.stock !== "" ? Number(initial.stock) : null,
        preorderEta: initial.sale_mode === "preorder" ? initial.preorder_eta || null : null,
      })
    : "";

  const set = <K extends keyof ProductFormValue>(k: K, value: ProductFormValue[K]) => setV((prev) => ({ ...prev, [k]: value }));

  async function addCategory() {
    if (!newCategory.trim()) return;
    const res = await createCategoryAction(newCategory);
    if (!res.ok) return toast.error(t(res.error));
    setCategories((c) => [...c, res.data]);
    set("category_id", res.data.id);
    setNewCategory("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setFormError(null);
    const res = await saveProductAction(productId, {
      ...v,
      price: v.price === "" ? NaN : Number(v.price),
      promo_price: v.promo_price,
      stock: v.stock,
      category_id: v.category_id || null,
      preorder_eta: v.sale_mode === "preorder" ? v.preorder_eta || null : null,
    });
    setPending(false);
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {});
      setFormError(res.error);
      return;
    }
    toast.success(t("Produit enregistré."));
    router.push("/dashboard/products");
    router.refresh();
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Panel className="px-5 sm:px-7">
        {formError ? <Notice tone="danger" className="mt-5">{t(formError)}</Notice> : null}
        <FormSection title={t("Informations")}>
          <Field label={t("Nom du produit")} htmlFor="p-name" error={errors.name}>
            <Input id="p-name" value={v.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(errors.name)} />
          </Field>
          <Field label={t("Description")} htmlFor="p-desc" optional>
            <Textarea id="p-desc" rows={4} value={v.description} onChange={(e) => set("description", e.target.value)} />
          </Field>
          <Field label={t("Catégorie")} htmlFor="p-cat" optional>
            <div className="flex flex-col gap-2 sm:flex-row">
              <NativeSelect id="p-cat" value={v.category_id} onChange={(e) => set("category_id", e.target.value)} className="sm:max-w-xs">
                <option value="">{t("Sans catégorie")}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
              <div className="flex flex-1 gap-2">
                <Input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder={t("Nouvelle catégorie")} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void addCategory())} />
                <Button type="button" variant="secondary" onClick={() => void addCategory()} disabled={!newCategory.trim()}>
                  {t("Créer")}
                </Button>
              </div>
            </div>
          </Field>
        </FormSection>

        <FormSection title={t("Photos")} description={t("La première photo est utilisée dans la boutique et les partages.")}>
          <ImageListUploader storeId={storeId} value={v.images} onChange={(images) => set("images", images)} />
        </FormSection>

        <FormSection title={t("Prix")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Prix")} htmlFor="p-price" error={errors.price}>
              <InputGroup id="p-price" type="number" min={0} step={50} suffix="FCFA" value={v.price} onChange={(e) => set("price", e.target.value)} aria-invalid={Boolean(errors.price)} />
            </Field>
            <Field label={t("Prix promotionnel")} htmlFor="p-promo" optional error={errors.promo_price} hint={t("Affiché barré à côté du prix normal.")}>
              <InputGroup id="p-promo" type="number" min={0} step={50} suffix="FCFA" value={v.promo_price} onChange={(e) => set("promo_price", e.target.value)} />
            </Field>
          </div>
        </FormSection>

        <FormSection title={t("Variantes")} description={t("Tailles, couleurs, contenances… Un prix vide reprend le prix du produit.")}>
          {v.variants.length ? (
            <div className="overflow-hidden rounded-md border border-line">
              {v.variants.map((variant, i) => (
                <div key={variant.id} className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 last:border-0">
                  <Input
                    value={variant.name}
                    onChange={(e) => set("variants", v.variants.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                    placeholder={t("Ex. Taille M")}
                    className="h-8 min-w-[140px] flex-1"
                    aria-label={t("Nom de la variante")}
                  />
                  <div className="w-36">
                    <InputGroup
                      type="number"
                      min={0}
                      suffix="FCFA"
                      className="h-8"
                      value={variant.price ?? ""}
                      onChange={(e) => set("variants", v.variants.map((x, j) => (j === i ? { ...x, price: e.target.value === "" ? null : Number(e.target.value) } : x)))}
                      aria-label={t("Prix de la variante")}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-ink-2">
                    <Switch checked={variant.available} onCheckedChange={(c) => set("variants", v.variants.map((x, j) => (j === i ? { ...x, available: c } : x)))} />
                    {t("Disponible")}
                  </label>
                  <Button type="button" size="icon-sm" variant="danger-ghost" aria-label={t("Supprimer la variante")} onClick={() => set("variants", v.variants.filter((_, j) => j !== i))}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
          {errors["variants"] ? <p className="text-xs text-danger-ink">{errors["variants"]}</p> : null}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="self-start"
            onClick={() => set("variants", [...v.variants, { id: Math.random().toString(36).slice(2, 10), name: "", price: null, available: true }])}
          >
            <Plus /> {t("Ajouter une variante")}
          </Button>
        </FormSection>

        <FormSection title={t("Disponibilité")} description={t("Un article en précommande se paie d'avance (en totalité ou par acompte) et attend l'arrivée du lot.")}>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["in_stock", "preorder"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => set("sale_mode", mode)}
                className={
                  "rounded-md border px-3 py-2.5 text-left text-[13px] " +
                  (v.sale_mode === mode ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line-strong")
                }
              >
                <span className="block font-medium">{mode === "in_stock" ? t("Disponible maintenant") : t("Précommande")}</span>
                <span className="text-xs text-ink-3">{mode === "in_stock" ? t("Livré dès la commande confirmée.") : t("Commandé à l'étranger, livré à l'arrivée du lot.")}</span>
              </button>
            ))}
          </div>
          {v.sale_mode === "preorder" ? (
            <Field label={t("Arrivée prévue")} htmlFor="p-eta" optional hint={t("Affichée au client sur la boutique et sur son suivi.")} className="sm:max-w-[220px]">
              <Input id="p-eta" type="date" value={v.preorder_eta} onChange={(e) => set("preorder_eta", e.target.value)} />
            </Field>
          ) : null}
        </FormSection>

        <FormSection title={t("Stock")} description={t("Activez le suivi pour décompter automatiquement les ventes.")}>
          <label className="flex items-center gap-3 text-[13.5px]">
            <Switch checked={v.track_stock} onCheckedChange={(c) => set("track_stock", c)} />
            {t("Suivre le stock de ce produit")}
          </label>
          {v.track_stock ? (
            <Field label={t("Quantité disponible")} htmlFor="p-stock" error={errors.stock} className="sm:max-w-[200px]">
              <Input id="p-stock" type="number" min={0} value={v.stock} onChange={(e) => set("stock", e.target.value)} />
            </Field>
          ) : null}
          <Field label={t("SKU / référence interne")} htmlFor="p-sku" optional error={errors.sku} className="sm:max-w-xs">
            <Input id="p-sku" value={v.sku} onChange={(e) => set("sku", e.target.value)} />
          </Field>
        </FormSection>
      </Panel>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-[72px] lg:self-start">
        <Panel className="p-5">
          <Field label={t("Statut")} htmlFor="p-status">
            <NativeSelect id="p-status" value={v.status} onChange={(e) => set("status", e.target.value as ProductStatus)}>
              <option value="active">{t("En vente (visible en boutique)")}</option>
              <option value="inactive">{t("Masqué")}</option>
              <option value="archived">{t("Archivé")}</option>
            </NativeSelect>
          </Field>
          <Button type="submit" variant="primary" block size="lg" className="mt-5" loading={pending}>
            {t("Enregistrer")}
          </Button>
        </Panel>
        {productId && share ? (
          <Panel className="flex flex-col gap-3 p-5">
            <div>
              <p className="text-[13.5px] font-semibold">{t("Lien à partager")}</p>
              <p className="mt-0.5 text-xs text-ink-3">{t("Collez-le dans votre groupe WhatsApp : le client commande et paie seul.")}</p>
            </div>
            {share.published ? (
              <>
                <p className="truncate rounded-sm bg-subtle px-2 py-1.5 font-mono text-[12.5px]">{share.url}</p>
                <Button
                  type="button"
                  variant="primary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(groupPost);
                      toast.success(t("Message copié : collez-le dans votre groupe."));
                    } catch {
                      toast.error(t("Copie impossible sur cet appareil."));
                    }
                  }}
                >
                  <Copy /> {t("Copier pour mon groupe")}
                </Button>
                <Button asChild variant="whatsapp">
                  <a href={whatsappShareUrl(groupPost)} target="_blank" rel="noopener noreferrer">
                    <MessageCircle /> {t("Partager sur WhatsApp")}
                  </a>
                </Button>
              </>
            ) : (
              <Notice tone="neutral">{t("Publiez la boutique et mettez l'article en vente pour obtenir son lien.")}</Notice>
            )}
            {initial.sale_mode === "preorder" ? (
              <Button type="button" variant="secondary" onClick={() => setArrivedOpen(true)}>
                <PackageCheck /> {t("Lot arrivé")}
              </Button>
            ) : null}
          </Panel>
        ) : null}
        {productId ? (
          <Button type="button" variant="danger-ghost" onClick={() => setDeleteOpen(true)}>
            <Trash2 /> {t("Supprimer le produit")}
          </Button>
        ) : null}
      </aside>

      <Dialog open={arrivedOpen} onOpenChange={setArrivedOpen}>
        <DialogContent
          size="sm"
          title={t("Le lot est arrivé ?")}
          description={t("Toutes les précommandes payées de cet article passent en « Confirmée ». Chaque client le voit sur son lien de suivi.")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setArrivedOpen(false)}>
                {t("Annuler")}
              </Button>
              <Button
                variant="primary"
                loading={arrivedPending}
                onClick={async () => {
                  setArrivedPending(true);
                  const res = await markPreorderArrivedAction(productId!, arrivedNote);
                  setArrivedPending(false);
                  if (!res.ok) return toast.error(t(res.error));
                  toast.success(t(res.message ?? "Enregistré."));
                  setArrivedOpen(false);
                  router.refresh();
                }}
              >
                {t("Confirmer l'arrivée")}
              </Button>
            </>
          }
        >
          <Field label={t("Message aux clients")} htmlFor="arrived-note" optional>
            <Textarea id="arrived-note" rows={2} value={arrivedNote} onChange={(e) => setArrivedNote(e.target.value)} placeholder={t("Ex. Votre colis est arrivé à Yaoundé, livraison dès demain.")} />
          </Field>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent
          size="sm"
          title={t("Supprimer ce produit ?")}
          description={t("Cette action est définitive. Les commandes existantes conservent le nom et le prix de l'article.")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
                {t("Annuler")}
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  const res = await deleteProductAction(productId!);
                  if (!res.ok) return toast.error(t(res.error));
                  toast.success(t(res.message ?? "Supprimé."));
                  router.push("/dashboard/products");
                  router.refresh();
                }}
              >
                {t("Supprimer")}
              </Button>
            </>
          }
        />
      </Dialog>
    </form>
  );
}
