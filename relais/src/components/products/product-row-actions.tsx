"use client";

import { useI18n } from "@/i18n/client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Ellipsis, ExternalLink, EyeOff, Eye, MessageCircle, Pencil, Link2 } from "lucide-react";
import { setProductStatusAction } from "@/lib/actions/products";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import type { ProductStatus } from "@/types/domain";

export function ProductStatusToggle({ id, status, disabled }: { id: string; status: ProductStatus; disabled?: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [checked, setChecked] = React.useState(status === "active");
  const [pending, startTransition] = React.useTransition();
  return (
    <Switch
      checked={checked}
      disabled={disabled || pending || status === "archived"}
      aria-label={checked ? t("Masquer le produit") : t("Mettre en vente")}
      onCheckedChange={(c) => {
        setChecked(c);
        startTransition(async () => {
          const res = await setProductStatusAction(id, c ? "active" : "inactive");
          if (!res.ok) {
            setChecked(!c);
            toast.error(t(res.error));
          } else router.refresh();
        });
      }}
    />
  );
}

export function ProductRowActions({ id, status, shareUrl, shareText, canManage }: { id: string; status: ProductStatus; shareUrl: string | null; shareText: string; canManage: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  async function setStatus(s: ProductStatus) {
    const res = await setProductStatusAction(id, s);
    if (!res.ok) return toast.error(t(res.error));
    router.refresh();
  }
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={t("Actions")}>
          <Ellipsis />
        </Button>
      </DropdownTrigger>
      <DropdownContent>
        {canManage ? (
          <DropdownItem asChild>
            <Link href={`/dashboard/products/${id}`}>
              <Pencil /> {t("Modifier")}
            </Link>
          </DropdownItem>
        ) : null}
        {shareUrl ? (
          <>
            <DropdownItem asChild>
              <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle /> {t("Partager sur WhatsApp")}
              </a>
            </DropdownItem>
            <DropdownItem
              onSelect={async () => {
                await navigator.clipboard.writeText(shareText);
                toast.success(t("Message copié : collez-le dans votre groupe."));
              }}
            >
              <Copy /> {t("Copier pour mon groupe")}
            </DropdownItem>
            <DropdownItem
              onSelect={async () => {
                await navigator.clipboard.writeText(shareUrl);
                toast.success(t("Lien copié."));
              }}
            >
              <Link2 /> {t("Copier le lien")}
            </DropdownItem>
            <DropdownItem asChild>
              <a href={shareUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> {t("Voir en boutique")}
              </a>
            </DropdownItem>
          </>
        ) : null}
        {canManage && status === "archived" ? (
          <>
            <DropdownSeparator />
            <DropdownItem onSelect={() => void setStatus("inactive")}>
              <Eye /> {t("Désarchiver")}
            </DropdownItem>
          </>
        ) : canManage ? (
          <>
            <DropdownSeparator />
            <DropdownItem onSelect={() => void setStatus("archived")}>
              <EyeOff /> {t("Archiver")}
            </DropdownItem>
          </>
        ) : null}
      </DropdownContent>
    </Dropdown>
  );
}
