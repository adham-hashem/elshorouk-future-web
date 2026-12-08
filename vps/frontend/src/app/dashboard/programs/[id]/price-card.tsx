"use client";
import { useState } from "react";
import { ActionForm, ActionButton, Field, SubmitButton } from "@/components/ui";
import { PlanEditor, type PlanRow } from "@/components/finance-forms";
import { useI18n } from "@/components/providers";
import { savePrice, deletePrice } from "@/app/actions/setup";
import { money } from "@/lib/utils";

export function PriceCard({ programId, intake, price, profileFee = 0 }: { programId: string; intake: { id: string; name: string }; price: any | null; profileFee?: number }) {
  const { t, locale, currency } = useI18n();
  const [amount, setAmount] = useState<number>(Number(price?.price ?? 0));
  const [rows, setRows] = useState<PlanRow[]>(price?.installments ?? []);
  const [eqPrep, setEqPrep] = useState<number>(Number(price?.equivalence_prep ?? 0));
  const [eqPrimary, setEqPrimary] = useState<number>(Number(price?.equivalence_primary ?? 0));
  return (
    <div className={`card p-4 ${price ? "" : "border-dashed"}`}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-black">{intake.name}</h3>
        {price ? <span className="badge bg-primary/10 text-primary">{money(price.price, locale, currency)}</span> : <span className="badge bg-border text-muted">—</span>}
      </div>
      <ActionForm action={savePrice} className="space-y-3">
        <input type="hidden" name="program_id" value={programId} />
        <input type="hidden" name="intake_id" value={intake.id} />
        <input type="hidden" name="installments" value={JSON.stringify(rows)} />
        <Field label={t("p.price")}>
          <input name="price" type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="input" />
        </Field>
        {profileFee > 0 && (
          <p className="text-xs text-muted -mt-1">
            + {t("s.profile_fee")}: {money(profileFee, locale, currency)} = <b>{money(amount + profileFee, locale, currency)}</b> ({t("p.profile_fee_total")})
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("p.equiv_prep")}>
            <input name="equivalence_prep" type="number" min={0} step="0.01" value={eqPrep} onChange={(e) => setEqPrep(Number(e.target.value))} className="input" />
          </Field>
          <Field label={t("p.equiv_primary")}>
            <input name="equivalence_primary" type="number" min={0} step="0.01" value={eqPrimary} onChange={(e) => setEqPrimary(Number(e.target.value))} className="input" />
          </Field>
        </div>
        <div>
          <p className="label">{t("e.installments")}</p>
          <PlanEditor rows={rows} setRows={setRows} total={amount} />
        </div>
        <div className="flex gap-2">
          <SubmitButton className="btn-sm">{t("c.save")}</SubmitButton>
          {price && (
            <ActionButton run={deletePrice.bind(null, programId, intake.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600">
              {t("c.delete")}
            </ActionButton>
          )}
        </div>
      </ActionForm>
    </div>
  );
}
