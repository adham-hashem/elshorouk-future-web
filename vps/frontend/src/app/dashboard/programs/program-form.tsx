"use client";
import { Pencil, Plus } from "lucide-react";
import { ActionForm, Field, Modal, SubmitButton, Toggle, DynIcon } from "@/components/ui";
import { FileInput } from "@/components/file-input";
import { useI18n } from "@/components/providers";
import { ICON_NAMES } from "@/components/icons";
import { saveProgram } from "@/app/actions/setup";
import { useState } from "react";

export function IconPicker({ name, defaultValue, onChange }: { name: string; defaultValue?: string; onChange?: (v: string) => void }) {
  const [v, setVRaw] = useState(defaultValue || "GraduationCap");
  const setV = (x: string) => {
    setVRaw(x);
    onChange?.(x);
  };
  return (
    <div>
      <input type="hidden" name={name} value={v} />
      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto rounded-xl border border-border p-2">
        {ICON_NAMES.map((n) => (
          <button key={n} type="button" title={n} onClick={() => setV(n)}
            className={`size-9 grid place-items-center rounded-lg ${v === n ? "bg-primary text-white" : "hover:bg-primary/10"}`}>
            <DynIcon name={n} className="size-5" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProgramFormButton({ program }: { program?: any }) {
  const { t } = useI18n();
  const p = program ?? { active: true, show_on_site: true };
  return (
    <Modal
      wide
      title={program ? t("p.edit") : t("p.new")}
      trigger={(o) =>
        program ? (
          <button className="btn-outline btn-sm" onClick={o}><Pencil className="size-4" /></button>
        ) : (
          <button className="btn-primary" onClick={o}><Plus className="size-4" />{t("p.new")}</button>
        )
      }
    >
      {(close) => (
        <ActionForm action={saveProgram} onSuccess={close} className="grid sm:grid-cols-2 gap-4">
          {program && <input type="hidden" name="id" value={program.id} />}
          <Field label={`${t("p.name_ar")} *`}><input name="name_ar" defaultValue={p.name_ar} required className="input" /></Field>
          <Field label={t("p.name_en")}><input name="name_en" defaultValue={p.name_en} className="input" dir="ltr" /></Field>
          <Field label={t("p.short_ar")}><textarea name="short_ar" defaultValue={p.short_ar} rows={2} className="input" /></Field>
          <Field label={t("p.short_en")}><textarea name="short_en" defaultValue={p.short_en} rows={2} className="input" dir="ltr" /></Field>
          <Field label={t("p.desc_ar")} hint={t("set.page_content_hint")}><textarea name="description_ar" defaultValue={p.description_ar} rows={5} className="input" /></Field>
          <Field label={t("p.desc_en")}><textarea name="description_en" defaultValue={p.description_en} rows={5} className="input" dir="ltr" /></Field>
          <Field label={t("p.duration_ar")}><input name="duration_ar" defaultValue={p.duration_ar} className="input" /></Field>
          <Field label={t("p.duration_en")}><input name="duration_en" defaultValue={p.duration_en} className="input" dir="ltr" /></Field>
          <Field label={t("p.slug")}><input name="slug" defaultValue={p.slug} className="input" dir="ltr" /></Field>
          <Field label={t("c.sort_order")}><input name="sort_order" type="number" defaultValue={p.sort_order ?? 0} className="input" /></Field>
          <Field label={t("c.icon")}><IconPicker name="icon" defaultValue={p.icon} /></Field>
          <FileInput name="image_url" bucket="public" defaultValue={p.image_url} label={t("c.image")} />
          <div className="flex gap-6 sm:col-span-2">
            <Toggle name="active" defaultChecked={p.active} label={t("c.active")} />
            <Toggle name="show_on_site" defaultChecked={p.show_on_site} label={t("p.show_on_site")} />
          </div>
          <SubmitButton className="sm:col-span-2">{t("c.save")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}
