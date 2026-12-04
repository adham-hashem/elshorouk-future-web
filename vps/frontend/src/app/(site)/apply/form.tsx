"use client";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { ActionForm, Field, SubmitButton } from "@/components/ui";
import { useI18n } from "@/components/providers";
import { submitApplication } from "@/app/actions/public";

export function ApplyForm({ programs, selected }: { programs: { id: string; name: string }[]; selected?: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  if (done)
    return (
      <div className="text-center py-10">
        <CheckCircle2 className="size-16 text-accent mx-auto" />
        <p className="mt-4 text-xl font-black">{t("ap.sent")}</p>
      </div>
    );
  return (
    <ActionForm action={submitApplication} onSuccess={() => setDone(true)} className="grid sm:grid-cols-2 gap-4">
      <input name="website" className="hidden" tabIndex={-1} autoComplete="off" />
      <Field label={`${t("c.name")} *`} className="sm:col-span-2">
        <input name="full_name" required minLength={3} className="input" />
      </Field>
      <Field label={`${t("c.phone")} *`}>
        <input name="phone" required minLength={8} className="input" dir="ltr" inputMode="tel" />
      </Field>
      <Field label={`${t("c.email")} (${t("c.optional")})`}>
        <input name="email" type="email" className="input" dir="ltr" />
      </Field>
      <Field label={`${t("s.national_id")} (${t("c.optional")})`}>
        <input name="national_id" className="input" dir="ltr" inputMode="numeric" maxLength={14} />
      </Field>
      <Field label={t("ap.program")}>
        <select name="program_id" className="input" defaultValue={selected ?? ""}>
          <option value="">{t("c.select")}</option>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label={t("ap.message")} className="sm:col-span-2">
        <textarea name="message" rows={4} className="input" />
      </Field>
      <SubmitButton className="sm:col-span-2 py-3.5">{t("c.submit")}</SubmitButton>
    </ActionForm>
  );
}
