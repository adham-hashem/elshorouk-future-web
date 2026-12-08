"use client";
import { useMemo, useState } from "react";
import { BadgeCheck, AlertCircle } from "lucide-react";
import { ActionForm, Field, SubmitButton } from "./ui";
import { FileInput } from "./file-input";
import { useI18n } from "./providers";
import { saveStudent } from "@/app/actions/students";
import { parseNationalId } from "@/lib/nid";
import { ageFrom, pick } from "@/lib/utils";

export type CustomField = { id: string; key: string; label_ar: string; label_en: string; type: string; options: string[]; required: boolean };

export function CustomFieldInput({ f, value, preview }: { f: CustomField; value: any; preview?: string | null }) {
  const { locale, t } = useI18n();
  const label = pick(f as any, "label", locale);
  const name = `cf_${f.key}`;
  if (f.type === "image" || f.type === "file")
    return <FileInput name={name} bucket="documents" defaultValue={value} previewUrl={preview} kind={f.type === "image" ? "image" : "file"} label={label} required={f.required} />;
  if (f.type === "checkbox")
    return (
      <label className="flex items-center gap-2 font-semibold text-sm mt-7">
        <input type="checkbox" name={name} defaultChecked={!!value} className="size-4 accent-[rgb(var(--primary))]" /> {label}
      </label>
    );
  const req = f.required ? <span className="text-rose-500">*</span> : null;
  return (
    <div>
      <label className="label">{label} {req}</label>
      {f.type === "textarea" ? (
        <textarea name={name} defaultValue={value ?? ""} required={f.required} rows={3} className="input" />
      ) : f.type === "select" ? (
        <select name={name} defaultValue={value ?? ""} required={f.required} className="input">
          <option value="">{t("c.select")}</option>
          {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input
          name={name}
          defaultValue={value ?? ""}
          required={f.required}
          className="input"
          type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "email" ? "email" : f.type === "phone" ? "tel" : "text"}
          dir={["email", "phone", "number"].includes(f.type) ? "ltr" : undefined}
          step="any"
        />
      )}
    </div>
  );
}

export function StudentForm({
  student,
  intakes,
  fields,
  previews,
  canDocs,
  prefill,
  applicationId,
}: {
  student?: any;
  intakes: any[];
  fields: CustomField[];
  previews: Record<string, string | null>;
  canDocs: boolean;
  prefill?: Record<string, string>;
  applicationId?: string;
}) {
  const { t, locale } = useI18n();
  const v = (k: string) => student?.[k] ?? prefill?.[k] ?? "";
  const [nid, setNid] = useState<string>(v("national_id"));
  const info = useMemo(() => parseNationalId(nid), [nid]);
  const selectedIntake = intakes.find((i) => i.id === v("intake_id"));

  return (
    <ActionForm action={saveStudent} redirectTo={(id) => `/dashboard/students/${id}`} className="space-y-6">
      {student && <input type="hidden" name="id" value={student.id} />}
      {applicationId && <input type="hidden" name="application_id" value={applicationId} />}

      <section className="card p-5 md:p-6">
        <h2 className="font-black text-lg mb-5">{t("s.basic")}</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Field label={`${t("s.name_ar")} *`}>
            <input name="full_name_ar" defaultValue={v("full_name_ar")} required className="input" />
          </Field>
          <Field label={t("s.name_en")}>
            <input name="full_name_en" defaultValue={v("full_name_en")} className="input" dir="ltr" />
          </Field>
          <Field label={`${t("s.national_id")} *`}>
            <input
              name="national_id"
              value={nid}
              onChange={(e) => setNid(e.target.value)}
              required
              maxLength={14}
              inputMode="numeric"
              className="input font-mono tracking-wider"
              dir="ltr"
            />
          </Field>
          <div className="md:col-span-2 xl:col-span-3">
            {nid.length >= 14 && !info ? (
              <p className="flex items-center gap-2 text-rose-600 text-sm font-bold"><AlertCircle className="size-4" />{t("s.nid_invalid")}</p>
            ) : info ? (
              <div className="flex flex-wrap gap-2 text-sm">
                <span className="badge bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"><BadgeCheck className="size-3.5" />{t("s.birth_date")}: {info.birthDate}</span>
                <span className="badge bg-primary/10 text-primary">{t("s.age")}: {ageFrom(info.birthDate)} {t("s.years_old")}</span>
                <span className="badge bg-primary/10 text-primary">{t("s.gender")}: {t(`s.${info.gender}`)}</span>
                <span className="badge bg-primary/10 text-primary">{t("s.governorate")}: {locale === "ar" ? info.governorateAr : info.governorateEn}</span>
              </div>
            ) : (
              <p className="text-xs text-muted">{t("s.nid_auto")}</p>
            )}
          </div>
          <Field label={t("s.qualification")} className="md:col-span-2 xl:col-span-1">
            <input name="qualification" defaultValue={v("qualification")} className="input" />
          </Field>
          <Field label={t("s.cert_type")}>
            <select name="cert_type" defaultValue={v("cert_type") || "secondary"} className="input">
              {["secondary", "preparatory", "primary", "other"].map((x) => <option key={x} value={x}>{t(`s.cert_${x}`)}</option>)}
            </select>
          </Field>
          <Field label={t("s.study_mode")}>
            <select name="study_mode" defaultValue={v("study_mode") || "regular"} className="input">
              {["regular", "distance"].map((x) => <option key={x} value={x}>{t(`s.mode_${x}`)}</option>)}
            </select>
          </Field>
          <Field label={t("s.intake")} hint={!student ? t("s.profile_fee_note") : undefined}>
            <select name="intake_id" defaultValue={v("intake_id")} className="input">
              <option value="">{t("c.select")}</option>
              {intakes.map((i) => (
                <option key={i.id} value={i.id} disabled={!i.is_open && i.id !== selectedIntake?.id}>
                  {pick(i, "name", locale)} — {i.academic_years?.name}
                  {Number(i.profile_fee) > 0 ? ` (${t("s.profile_fee")}: ${i.profile_fee})` : ""}
                </option>
              ))}
            </select>
          </Field>
          {student && (
            <Field label={t("s.status")}>
              <select name="status" defaultValue={student.status} className="input">
                {["active", "suspended", "graduated", "withdrawn"].map((x) => <option key={x} value={x}>{t(`s.st_${x}`)}</option>)}
              </select>
            </Field>
          )}
        </div>
      </section>

      <section className="card p-5 md:p-6">
        <h2 className="font-black text-lg mb-5">{t("s.contact")}</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Field label={`${t("s.phone")} *`}>
            <input name="phone" defaultValue={v("phone")} required className="input" dir="ltr" inputMode="tel" />
          </Field>
          <Field label={t("s.guardian_name")}>
            <input name="guardian_name" defaultValue={v("guardian_name")} className="input" />
          </Field>
          <Field label={t("s.guardian_phone")}>
            <input name="guardian_phone" defaultValue={v("guardian_phone")} className="input" dir="ltr" inputMode="tel" />
          </Field>
          <Field label={t("s.email")}>
            <input name="email" type="email" defaultValue={v("email")} className="input" dir="ltr" />
          </Field>
          <Field label={t("s.address")} hint={t("s.address_hint")} className="md:col-span-2 xl:col-span-4">
            <textarea name="address" defaultValue={v("address")} rows={2} className="input" />
          </Field>
        </div>
      </section>

      {canDocs && (
        <section className="card p-5 md:p-6">
          <h2 className="font-black text-lg mb-5">{t("s.documents")}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <FileInput name="photo_path" bucket="documents" defaultValue={student?.photo_path} previewUrl={previews.photo_path} label={t("s.photo")} />
            <FileInput name="id_card_path" bucket="documents" defaultValue={student?.id_card_path} previewUrl={previews.id_card_path} label={t("s.id_card")} />
            <FileInput name="birth_cert_path" bucket="documents" defaultValue={student?.birth_cert_path} previewUrl={previews.birth_cert_path} label={t("s.birth_cert")} />
            <FileInput name="qualification_path" bucket="documents" defaultValue={student?.qualification_path} previewUrl={previews.qualification_path} label={t("s.qualification_doc")} />
          </div>
        </section>
      )}

      {fields.length > 0 && (
        <section className="card p-5 md:p-6">
          <h2 className="font-black text-lg mb-5">{t("s.extra")}</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {fields.map((f) => (
              <CustomFieldInput key={f.id} f={f} value={student?.custom_data?.[f.key]} preview={previews[`cf_${f.key}`]} />
            ))}
          </div>
        </section>
      )}

      <section className="card p-5 md:p-6">
        <Field label={t("c.notes")}>
          <textarea name="notes" defaultValue={v("notes")} rows={2} className="input" />
        </Field>
      </section>

      <div className="flex gap-2 sticky bottom-3 z-10">
        <SubmitButton className="px-10 py-3 shadow-xl">{t("c.save")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
