import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { apiRaw } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s || !s.perms.has("students.view")) return new NextResponse("Forbidden", { status: 403 });
  const p = new URLSearchParams(req.nextUrl.searchParams);
  p.delete("page");
  const r = await apiRaw(`/students/export-zip?${p.toString()}`);
  if (!r.ok) return new NextResponse(await r.text(), { status: r.status });
  return new Response(r.body, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": r.headers.get("content-disposition") ?? "attachment; filename=students-files.zip",
    },
  });
}
