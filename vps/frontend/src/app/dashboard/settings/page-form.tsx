"use client";
import { Pencil, Plus } from "lucide-react";
import { ActionForm, Field, Modal, SubmitButton, Toggle } from "@/components/ui";
import { FileInput } from "@/components/file-input";
import { useI18n } from "@/components/providers";
import { savePage } from "@/app/actions/settings";

export function PageForm({ page }: { page?: any }) {
  const { t } = useI18n();
  const p = page ?? { published: true, show_in_nav: true };
  return (
    <Modal
      wide
      title={page ? page.title_ar : t("set.page_new")}
      trigger={(o) => page ? <button className="btn-ghost btn-sm" onClick={o}><Pencil className="size-4" /></button> : <button className="btn-primary" onClick={o}><Plus className="size-4" />{t("set.page_new")}</button>}
    >
      {(close) => (
        <ActionForm action={savePage} onSuccess={close} className="grid sm:grid-cols-2 gap-4">
          {page && <input type="hidden" name="id" value={page.id} />}
          <Field label={`${t("c.title")} (${t("c.arabic")}) *`}><input name="title_ar" defaultValue={p.title_ar} required className="input" /></Field>
          <Field label={`${t("c.title")} (${t("c.english")})`}><input name="title_en" defaultValue={p.title_en} className="input" dir="ltr" /></Field>
          <Field label={`${t("c.text")} (${t("c.arabic")})`} hint={t("set.page_content_hint")}><textarea name="content_ar" defaultValue={p.content_ar} rows={10} className="input" /></Field>
          <Field label={`${t("c.text")} (${t("c.english")})`}><textarea name="content_en" defaultValue={p.content_en} rows={10} className="input" dir="ltr" /></Field>
          <Field label={t("p.slug")}><input name="slug" defaultValue={p.slug} className="input" dir="ltr" placeholder="about" /></Field>
          <Field label={t("c.sort_order")}><input name="sort_order" type="number" defaultValue={p.sort_order ?? 0} className="input" /></Field>
          <div className="sm:col-span-2"><FileInput name="image_url" bucket="public" defaultValue={p.image_url} label={t("c.image")} /></div>
          <div className="sm:col-span-2 flex gap-6">
            <Toggle name="published" defaultChecked={p.published} label={t("set.published")} />
            <Toggle name="show_in_nav" defaultChecked={p.show_in_nav} label={t("set.show_in_nav")} />
          </div>
          <SubmitButton className="sm:col-span-2">{t("c.save")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}
