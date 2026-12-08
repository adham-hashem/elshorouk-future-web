"use client";
import { ActionForm, ActionButton, Field, SubmitButton } from "@/components/ui";
import { useI18n } from "@/components/providers";
import { saveSubject, deleteSubject, saveLecture, deleteLecture } from "@/app/actions/subjects";

export function SubjectsCard({ programId, subjects }: { programId: string; subjects: any[] }) {
  const { t } = useI18n();
  return (
    <section className="mt-10">
      <h2 className="text-lg font-black mb-1">{t("sub.title")}</h2>
      <p className="text-sm text-muted mb-4">{t("sub.hint")}</p>
      <div className="space-y-4">
        {subjects.map((s) => (
          <div key={s.id} className="card p-4 space-y-3">
            <ActionForm action={saveSubject} className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr_5rem_auto] items-end">
              <input type="hidden" name="id" value={s.id} />
              <Field label={t("sub.name_ar")}><input name="name_ar" defaultValue={s.name_ar} required className="input" /></Field>
              <Field label={t("sub.name_en")}><input name="name_en" defaultValue={s.name_en ?? ""} className="input" dir="ltr" /></Field>
              <Field label={t("sub.schedule")}><input name="schedule" defaultValue={s.schedule ?? ""} className="input" placeholder={t("sub.schedule_ph")} /></Field>
              <Field label={t("sub.sort")}><input name="sort_order" type="number" defaultValue={s.sort_order} className="input" /></Field>
              <div className="flex gap-1">
                <SubmitButton className="btn-sm">{t("c.save")}</SubmitButton>
                <ActionButton run={deleteSubject.bind(null, s.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600">{t("c.delete")}</ActionButton>
              </div>
            </ActionForm>
            <div className="border-t border-border pt-3 space-y-2">
              <p className="text-xs font-bold text-muted">{t("sub.lectures")} ({(s.lectures ?? []).length})</p>
              {(s.lectures ?? []).map((l: any) => (
                <ActionForm key={l.id} action={saveLecture} className="grid gap-2 sm:grid-cols-[1fr_1.2fr_5rem_auto] items-center">
                  <input type="hidden" name="id" value={l.id} />
                  <input name="title" defaultValue={l.title} required className="input" />
                  <input name="url" defaultValue={`https://youtu.be/${l.youtube_id}`} required className="input" dir="ltr" />
                  <input name="sort_order" type="number" defaultValue={l.sort_order} className="input" />
                  <div className="flex gap-1">
                    <SubmitButton className="btn-sm">{t("c.save")}</SubmitButton>
                    <ActionButton run={deleteLecture.bind(null, l.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600">{t("c.delete")}</ActionButton>
                  </div>
                </ActionForm>
              ))}
              <ActionForm action={saveLecture} reset className="grid gap-2 sm:grid-cols-[1fr_1.2fr_auto] items-center">
                <input type="hidden" name="subject_id" value={s.id} />
                <input name="title" required placeholder={t("sub.lec_title")} className="input" />
                <input name="url" required placeholder={t("sub.lec_url")} className="input" dir="ltr" />
                <SubmitButton className="btn-sm btn-outline">{t("sub.add_lecture")}</SubmitButton>
              </ActionForm>
            </div>
          </div>
        ))}
        <div className="card p-4 border-dashed">
          <ActionForm action={saveSubject} reset className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr_auto] items-end">
            <input type="hidden" name="program_id" value={programId} />
            <Field label={t("sub.name_ar")}><input name="name_ar" required className="input" /></Field>
            <Field label={t("sub.name_en")}><input name="name_en" className="input" dir="ltr" /></Field>
            <Field label={t("sub.schedule")}><input name="schedule" className="input" placeholder={t("sub.schedule_ph")} /></Field>
            <SubmitButton className="btn-sm">{t("sub.add")}</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </section>
  );
}
