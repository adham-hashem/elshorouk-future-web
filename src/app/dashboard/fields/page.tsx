import { Trash2, Info } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { ActionButton } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { FieldForm } from "./field-form";
import { deleteField } from "@/app/actions/setup";

export default async function FieldsPage() {
  await requireStaff("fields.manage");
  const { t, locale } = await getI18n();
  const { data: fields } = await admin().from("custom_fields").select("*").order("sort_order").order("created_at");
  return (
    <div>
      <PageHeader title={t("fl.title")} actions={<FieldForm />} />
      <div className="card p-4 mb-5 flex gap-3 items-start bg-primary/5 border-primary/30">
        <Info className="size-5 text-primary shrink-0 mt-0.5" />
        <p className="text-sm font-semibold">{t("fl.hint")}</p>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr><th>{t("c.label")}</th><th>{t("fl.key")}</th><th>{t("fl.type")}</th><th>{t("fl.required")}</th><th>{t("fl.show_in_list")}</th><th>{t("c.status")}</th><th>{t("c.sort_order")}</th><th /></tr>
            </thead>
            <tbody>
              {((fields ?? []) as any[]).map((f) => (
                <tr key={f.id}>
                  <td className="font-bold">{pick(f, "label", locale)}</td>
                  <td className="font-mono text-xs" dir="ltr">{f.key}</td>
                  <td><span className="badge bg-primary/10 text-primary">{t(`fl.t_${f.type}`)}</span></td>
                  <td>{f.required ? "✓" : "—"}</td>
                  <td>{f.show_in_list ? "✓" : "—"}</td>
                  <td><StatusBadge status={f.active ? "active" : "cancelled"} label={f.active ? t("c.active") : t("c.inactive")} /></td>
                  <td>{f.sort_order}</td>
                  <td className="whitespace-nowrap">
                    <div className="flex">
                      <FieldForm field={f} />
                      <ActionButton run={deleteField.bind(null, f.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600"><Trash2 className="size-4" /></ActionButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!fields?.length && <p className="py-14 text-center text-muted">{t("fl.none")}</p>}
      </div>
    </div>
  );
}
