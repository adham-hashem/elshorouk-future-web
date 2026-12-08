import { requireStaff } from "@/lib/auth";
import { apiRaw } from "@/lib/api";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireStaff("students.view");
  const { id } = await params;
  const r = await apiRaw(`/students/${encodeURIComponent(id)}/application-form.docx`);
  if (!r.ok) return new Response(await r.text(), { status: r.status });
  return new Response(r.body, {
    headers: {
      "Content-Type": r.headers.get("content-type") ?? "application/octet-stream",
      "Content-Disposition": r.headers.get("content-disposition") ?? "attachment",
    },
  });
}
