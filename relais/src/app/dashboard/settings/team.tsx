"use client";

import { useI18n } from "@/i18n/client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserPlus, X } from "lucide-react";
import { createStaffInviteAction, removeMemberAction, revokeInvitationAction, updateMemberPermissionsAction } from "@/lib/actions/team";
import { STAFF_PERMISSIONS, PERMISSION_LABEL } from "@/lib/permissions";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/switch";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CopyButton } from "@/components/ui/client-helpers";
import { WhatsAppButton } from "@/components/ui/whatsapp-button";
import { Notice } from "@/components/ui/page";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { whatsappShareUrl, waMessages } from "@/lib/whatsapp";

type Member = { user_id: string; role: "owner" | "staff"; permissions: string[]; name: string; email: string | null; isMe: boolean };
type Invite = { id: string; label: string | null; permissions: string[]; expires_at: string; created_at: string };

function PermissionChecklist({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2.5">
      {STAFF_PERMISSIONS.map((p) => (
        <label key={p.key} className="flex items-start gap-2.5 text-[13.5px]">
          <Checkbox className="mt-0.5" checked={value.includes(p.key)} onCheckedChange={(c) => onChange(c ? [...value, p.key] : value.filter((x) => x !== p.key))} />
          <span>
            <span className="font-medium text-ink">{t(p.label)}</span>
            <span className="block text-xs text-ink-3">{t(p.hint)}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

export function TeamSettings({ members, invites, storeName, staff }: { members: Member[]; invites: Invite[]; storeName: string; staff: { used: number; max: number } }) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const canInvite = staff.used < staff.max;
  const router = useRouter();
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [perms, setPerms] = React.useState<string[]>(["orders.create", "orders.edit", "products.view"]);
  const [label, setLabel] = React.useState("");
  const [link, setLink] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<Member | null>(null);
  const [editPerms, setEditPerms] = React.useState<string[]>([]);
  const [pending, setPending] = React.useState(false);

  return (
    <Panel>
      <PanelHeader
        title={t("Équipe")}
        description={t("Les employés n'accèdent jamais aux paramètres, à la boutique en ligne ni à la gestion des livreurs.")}
        actions={
          !canInvite ? (
            <Link href="/dashboard/billing" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              {staff.max === 0 ? t("Choisir un plan") : t("Augmenter la limite")}
            </Link>
          ) : (
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setLink(null);
              setLabel("");
              setInviteOpen(true);
            }}
          >
            <UserPlus /> {t("Inviter un employé")}
          </Button>
          )
        }
      />
      <p className="border-b border-line bg-subtle px-5 py-2 text-xs text-ink-3">
        {staff.max === 0
          ? t("Votre plan ne comprend pas de compte employé.")
          : t("Employés et invitations : {used} / {max} inclus dans votre plan.", { used: staff.used, max: staff.max })}
      </p>
      <ul className="divide-y divide-line">
        {members.map((m) => (
          <li key={m.user_id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <Avatar name={m.name} size={32} />
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium text-ink">
                {m.name || m.email} {m.isMe ? <span className="font-normal text-ink-3">{t("(vous)")}</span> : null}
              </p>
              <p className="text-xs text-ink-3">
                {m.role === "owner" ? t("Propriétaire · tous les droits") : m.permissions.length ? m.permissions.map((p) => (PERMISSION_LABEL[p] ? t(PERMISSION_LABEL[p]) : p)).join(" · ") : t("Lecture des commandes uniquement")}
              </p>
            </div>
            {m.role === "owner" ? (
              <Badge tone="neutral" dot={false}>{t("Propriétaire")}</Badge>
            ) : (
              <div className="flex gap-1">
                <Button size="sm" variant="secondary" onClick={() => (setEditing(m), setEditPerms(m.permissions))}>
                  {t("Permissions")}
                </Button>
                <Button
                  size="sm"
                  variant="danger-ghost"
                  onClick={async () => {
                    const res = await removeMemberAction(m.user_id);
                    if (!res.ok) return toast.error(t(res.error));
                    toast.success(t(res.message ?? "Retiré."));
                    router.refresh();
                  }}
                >
                  {t("Retirer")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {invites.length ? (
        <div className="border-t border-line px-5 py-3">
          <p className="mb-2 text-xs font-medium text-ink-3">{t("Invitations en attente")}</p>
          <ul className="flex flex-col gap-2">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center gap-3 text-[13px]">
                <span className="flex-1 truncate text-ink-2">
                  {i.label || t("Invitation")} · {t("expire le {date}", { date: f.date(i.expires_at) })}
                </span>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("Révoquer")}
                  onClick={async () => {
                    const res = await revokeInvitationAction(i.id);
                    if (!res.ok) return toast.error(t(res.error));
                    router.refresh();
                  }}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent
          size="md"
          title={t("Inviter un employé")}
          description={t("Un lien d'invitation unique, valable 7 jours, à transmettre à la personne.")}
          footer={
            link ? (
              <Button variant="primary" onClick={() => setInviteOpen(false)}>
                {t("Terminé")}
              </Button>
            ) : (
              <>
                <Button variant="ghost" onClick={() => setInviteOpen(false)}>
                  {t("Annuler")}
                </Button>
                <Button
                  variant="primary"
                  loading={pending}
                  onClick={async () => {
                    setPending(true);
                    const res = await createStaffInviteAction(perms, label);
                    setPending(false);
                    if (!res.ok) return toast.error(t(res.error));
                    setLink(res.data.url);
                    router.refresh();
                  }}
                >
                  {t("Générer le lien")}
                </Button>
              </>
            )
          }
        >
          {link ? (
            <div className="flex flex-col gap-3">
              <Notice tone="success">{t("Invitation créée. La personne crée un compte ou se connecte, puis rejoint la boutique.")}</Notice>
              <p className="truncate rounded-md border border-line bg-subtle p-2.5 font-mono text-xs text-ink-2">{link}</p>
              <div className="flex gap-2">
                <CopyButton value={link} label={t("Copier le lien")} />
                <WhatsAppButton size="sm" label={t("Envoyer par WhatsApp")} href={whatsappShareUrl(waMessages(i18n).staffInvite({ storeName, url: link }))} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <Field label={t("Repère")} htmlFor="inv-label" optional hint={t("Pour vous souvenir à qui l'invitation est destinée.")}>
                <Input id="inv-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("Ex. Aïcha — caisse")} />
              </Field>
              <PermissionChecklist value={perms} onChange={setPerms} />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent
          size="md"
          title={`${t("Permissions")} — ${editing?.name || editing?.email || ""}`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setEditing(null)}>
                {t("Annuler")}
              </Button>
              <Button
                variant="primary"
                loading={pending}
                onClick={async () => {
                  if (!editing) return;
                  setPending(true);
                  const res = await updateMemberPermissionsAction(editing.user_id, editPerms);
                  setPending(false);
                  if (!res.ok) return toast.error(t(res.error));
                  toast.success(t("Permissions mises à jour."));
                  setEditing(null);
                  router.refresh();
                }}
              >
                {t("Enregistrer")}
              </Button>
            </>
          }
        >
          <PermissionChecklist value={editPerms} onChange={setEditPerms} />
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
