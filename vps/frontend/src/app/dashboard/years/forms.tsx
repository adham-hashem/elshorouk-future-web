"use client";
import { Pencil, Plus } from "lucide-react";
import { ActionForm, Field, Modal, SubmitButton, Toggle } from "@/components/ui";
import { useI18n } from "@/components/providers";
import { saveYear, saveIntake } from "@/app/actions/setup";

export function YearForm({ year }: { year?: any }) {
  const { t } = useI18n();
  return (
    <Modal
      title={year ? year.name : t("y.new")}
      trigger={(o) => year ? <button className="btn-ghost btn-sm" onClick={o}><Pencil className="size-4" /></button> : <button className="btn-primary" onClick={o}><Plus className="size-4" />{t("y.new")}</button>}
    >
      {(close) => (
        <ActionForm action={saveYear} onSuccess={close} className="grid sm:grid-cols-2 gap-4">
          {year && <input type="hidden" name="id" value={year.id} />}
          <Field label={t("y.name")} className="sm:col-span-2"><input name="name" defaultValue={year?.name} required className="input" dir="ltr" /></Field>
          <Field label={t("y.start")}><input type="date" name="start_date" defaultValue={year?.start_date ?? ""} className="input" /></Field>
          <Field label={t("y.end")}><input type="date" name="end_date" defaultValue={year?.end_date ?? ""} className="input" /></Field>
          {!year && (
            <>
              <Field label={t("y.intakes_count")}><input type="number" name="intakes_count" min={0} max={12} defaultValue={3} className="input" /></Field>
              <Field label={t("y.profile_fee")}><input type="number" name="profile_fee" min={0} step="0.01" defaultValue={0} className="input" /></Field>
            </>
          )}
          <div className="sm:col-span-2"><Toggle name="is_current" defaultChecked={year?.is_current ?? !year} label={t("y.current")} /></div>
          <SubmitButton className="sm:col-span-2">{t("c.save")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}

export function IntakeForm({ yearId, intake }: { yearId: string; intake?: any }) {
  const { t } = useI18n();
  return (
    <Modal
      title={intake ? intake.name_ar : t("y.add_intake")}
      trigger={(o) => intake ? <button className="btn-ghost btn-sm" onClick={o}><Pencil className="size-4" /></button> : <button className="btn-outline btn-sm" onClick={o}><Plus className="size-4" />{t("y.add_intake")}</button>}
    >
      {(close) => (
        <ActionForm action={saveIntake} onSuccess={close} className="grid sm:grid-cols-2 gap-4">
          {intake && <input type="hidden" name="id" value={intake.id} />}
          <input type="hidden" name="academic_year_id" value={yearId} />
          <Field label={`${t("c.name")} (${t("c.arabic")})`}><input name="name_ar" defaultValue={intake?.name_ar} required className="input" /></Field>
          <Field label={`${t("c.name")} (${t("c.english")})`}><input name="name_en" defaultValue={intake?.name_en} className="input" dir="ltr" /></Field>
          <Field label={t("y.start")}><input type="date" name="start_date" defaultValue={intake?.start_date ?? ""} className="input" /></Field>
          <Field label={t("y.end")}><input type="date" name="end_date" defaultValue={intake?.end_date ?? ""} className="input" /></Field>
          <Field label={t("y.profile_fee")}><input type="number" name="profile_fee" min={0} step="0.01" defaultValue={intake?.profile_fee ?? 0} className="input" /></Field>
          <div className="flex items-end pb-2"><Toggle name="is_open" defaultChecked={intake?.is_open ?? true} label={t("y.open")} /></div>
          <SubmitButton className="sm:col-span-2">{t("c.save")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}
