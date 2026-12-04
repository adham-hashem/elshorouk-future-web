import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { apiOrNull } from "@/lib/api";
import { PageHeader } from "@/components/dashboard-shell";
import { StudentForm } from "@/components/student-form";

export default async function EditStudent({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("students.edit");
  const { t } = await getI18n();
  const { id } = await params;
  const r = await apiOrNull<{ student: any; opts: any; previews: Record<string, string | null> }>(`/data/students/${encodeURIComponent(id)}/edit`);
  if (!r) notFound();
  const { student, opts, previews } = r;
  const canDocs = s.perms.has("students.documents");
  return (
    <div>
      <PageHeader title={t("s.edit")} subtitle={`${(student as any).full_name_ar} · ${(student as any).code}`} />
      <StudentForm student={student} intakes={opts.intakes} fields={opts.fields} previews={previews} canDocs={canDocs} />
    </div>
  );
}
