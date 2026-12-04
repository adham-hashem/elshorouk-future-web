"use client";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { ActionForm, Field, Modal, SubmitButton, Toggle } from "@/components/ui";
import { useI18n } from "@/components/providers";
import { saveField } from "@/app/actions/setup";

const TYPES = ["text", "textarea", "number", "date", "email", "phone", "select", "checkbox", "image", "file"];

export function FieldForm({ field }: { field?: any }) {
  const { t } = useI18n();
  const [type, setType] = useState(field?.type ?? "text");
  return (
    <Modal
      title={field ? field.label_ar : t("fl.new")}
      trigger={(o) => field ? <button className="btn-ghost btn-sm" onClick={o}><Pencil className="size-4" /></button> : <button className="btn-primary" onClick={o}><Plus className="size-4" />{t("fl.new")}</button>}
    >
      {(close) => (
        <ActionForm action={saveField} onSuccess={close} className="grid sm:grid-cols-2 gap-4">
          {field && <input type="hidden" name="id" value={field.id} />}
          <Field label={`${t("fl.label_ar")} *`}><input name="label_ar" defaultValue={field?.label_ar} required className="input" /></Field>
          <Field label={t("fl.label_en")}><input name="label_en" defaultValue={field?.label_en} className="input" dir="ltr" /></Field>
          {!field && <Field label={t("fl.key")}><input name="key" className="input font-mono" dir="ltr" placeholder="e.g. age" pattern="[A-Za-z0-9_]*" /></Field>}
          <Field label={t("fl.type")}>
            <select name="type" value={type} onChange={(e) => setType(e.target.value)} className="input">
              {TYPES.map((x) => <option key={x} value={x}>{t(`fl.t_${x}`)}</option>)}
            </select>
          </Field>
          {type === "select" && (
            <Field label={t("fl.options")} className="sm:col-span-2">
              <textarea name="options" defaultValue={(field?.options ?? []).join("\n")} rows={4} className="input" />
            </Field>
          )}
          <Field label={t("c.sort_order")}><input name="sort_order" type="number" defaultValue={field?.sort_order ?? 0} className="input" /></Field>
          <div className="sm:col-span-2 flex flex-wrap gap-6">
            <Toggle name="required" defaultChecked={field?.required} label={t("fl.required")} />
            <Toggle name="show_in_list" defaultChecked={field?.show_in_list} label={t("fl.show_in_list")} />
            <Toggle name="active" defaultChecked={field?.active ?? true} label={t("c.active")} />
          </div>
          <SubmitButton className="sm:col-span-2">{t("c.save")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}
