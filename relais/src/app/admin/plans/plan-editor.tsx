"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updatePlanAction } from "@/lib/actions/admin";
import { Panel, PanelHeader, PanelFooter } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { InputGroup, Input, NativeSelect } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PLAN_META, TRACKING_LEVEL } from "@/lib/status";
import { useI18n } from "@/i18n/client";
import type { Plan } from "@/types/domain";

export function PlanEditor({ plan, subscribers }: { plan: Plan; subscribers: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const free = plan.code === "free";
  const [v, setV] = React.useState({
    price_monthly: String(Number(plan.price_monthly)),
    max_couriers: String(plan.max_couriers),
    max_staff: String(plan.max_staff),
    tracking: plan.tracking,
    is_public: plan.is_public,
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  const meta = PLAN_META[plan.code];

  return (
    <Panel>
      <PanelHeader
        title={meta ? t(meta.name) : plan.code}
        description={`${meta?.tagline ? t(meta.tagline) : ""} ${t("{n} boutique(s) sur ce plan aujourd'hui.", { n: subscribers })}`}
      />
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
        <Field label={t("Prix mensuel")} htmlFor={`p-${plan.code}`} error={errors.price_monthly} hint={free ? t("Le plan gratuit reste à 0.") : undefined}>
          <InputGroup id={`p-${plan.code}`} type="number" min={0} step={500} suffix="FCFA" disabled={free} value={v.price_monthly} onChange={(e) => setV({ ...v, price_monthly: e.target.value })} />
        </Field>
        <Field label={t("Suivi des livraisons")} htmlFor={`tr-${plan.code}`}>
          <NativeSelect id={`tr-${plan.code}`} value={v.tracking} onChange={(e) => setV({ ...v, tracking: e.target.value as Plan["tracking"] })}>
            {(Object.keys(TRACKING_LEVEL) as Plan["tracking"][]).map((k) => (
              <option key={k} value={k}>
                {t(TRACKING_LEVEL[k])}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label={t("Livreurs maximum")} htmlFor={`c-${plan.code}`} error={errors.max_couriers}>
          <Input id={`c-${plan.code}`} type="number" min={0} max={500} value={v.max_couriers} onChange={(e) => setV({ ...v, max_couriers: e.target.value })} />
        </Field>
        <Field label={t("Employés maximum")} htmlFor={`s-${plan.code}`} error={errors.max_staff}>
          <Input id={`s-${plan.code}`} type="number" min={0} max={200} value={v.max_staff} onChange={(e) => setV({ ...v, max_staff: e.target.value })} />
        </Field>
        {!free ? (
          <label className="flex items-center gap-2.5 text-[13.5px] sm:col-span-2">
            <Switch checked={v.is_public} onCheckedChange={(c) => setV({ ...v, is_public: c })} />
            {t("Proposé aux commerçants (page Tarifs et Abonnement)")}
          </label>
        ) : null}
      </div>
      <PanelFooter>
        <Button
          variant="primary"
          loading={pending}
          onClick={async () => {
            setPending(true);
            const res = await updatePlanAction(plan.code, {
              price_monthly: v.price_monthly,
              max_couriers: v.max_couriers,
              max_staff: v.max_staff,
              tracking: v.tracking,
              is_public: v.is_public,
            });
            setPending(false);
            if (!res.ok) {
              setErrors(res.fieldErrors ?? {});
              return toast.error(t(res.error));
            }
            setErrors({});
            toast.success(t(res.message ?? ""));
            router.refresh();
          }}
        >
          {t("Enregistrer")}
        </Button>
      </PanelFooter>
    </Panel>
  );
}
