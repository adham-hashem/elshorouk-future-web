import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { filterOptions } from "@/lib/students-query";
import { admin } from "@/lib/supabase/server";
import { PageHeader } from "@/components/dashboard-shell";
import { StudentForm } from "@/components/student-form";

export default async function NewStudent({ searchParams }: { searchParams: Promise<{ app?: string }> }) {
  const s = await requireStaff("students.create");
  const { t } = await getI18n();
  const opts = await filterOptions();
  const sp = await searchParams;
  let prefill: Record<string, string> | undefined;
  if (sp.app) {
    const { data } = await admin().from("applications").select("*").eq("id", sp.app).maybeSingle();
    if (data) {
      const a = data as any;
      prefill = { full_name_ar: a.full_name, phone: a.phone, email: a.email ?? "", national_id: a.national_id ?? "", notes: a.message ?? "" };
    }
  }
  const current = opts.intakes.filter((i) => i.is_open);
  return (
    <div>
      <PageHeader title={t("s.new")} subtitle={prefill ? t("s.from_application") : undefined} />
      <StudentForm
        intakes={current.length ? current : opts.intakes}
        fields={opts.fields}
        previews={{}}
        canDocs={s.perms.has("students.documents") || s.perms.has("students.create")}
        prefill={prefill}
        applicationId={sp.app}
      />
    </div>
  );
}
