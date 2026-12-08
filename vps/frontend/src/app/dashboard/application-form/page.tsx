import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard-shell";
import { filterOptions } from "@/lib/students-query";
import { FormEditor } from "./form-editor";

export const dynamic = "force-dynamic";

export default async function ApplicationFormPage() {
  await requireStaff("settings.manage");
  const { t } = await getI18n();
  const [r, opts] = await Promise.all([
    api<{ form: any; keys: { key: string; ar: string }[] }>("/data/application-form"),
    filterOptions(),
  ]);
  const extra = (opts.fields as any[])
    .filter((f) => !["image", "file"].includes(f.type))
    .map((f) => ({ key: `cf_${f.key}`, ar: `cf_${f.key}` }));
  return (
    <div>
      <PageHeader title={t("af.title")} subtitle={t("af.sub")} />
      <FormEditor form={r.form} keys={r.keys} extra={extra} />
    </div>
  );
}
