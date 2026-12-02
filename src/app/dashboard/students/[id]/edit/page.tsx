import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { filterOptions } from "@/lib/students-query";
import { admin } from "@/lib/supabase/server";
import { studentDocUrls } from "@/lib/docs";
import { PageHeader } from "@/components/dashboard-shell";
import { StudentForm } from "@/components/student-form";

export default async function EditStudent({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("students.edit");
  const { t } = await getI18n();
  const { id } = await params;
  const [{ data: student }, opts] = await Promise.all([admin().from("students").select("*").eq("id", id).maybeSingle(), filterOptions()]);
  if (!student) notFound();
  const canDocs = s.perms.has("students.documents");
  const previews = canDocs ? await studentDocUrls(student, opts.fields) : {};
  return (
    <div>
      <PageHeader title={t("s.edit")} subtitle={`${(student as any).full_name_ar} · ${(student as any).code}`} />
      <StudentForm student={student} intakes={opts.intakes} fields={opts.fields} previews={previews} canDocs={canDocs} />
    </div>
  );
}
