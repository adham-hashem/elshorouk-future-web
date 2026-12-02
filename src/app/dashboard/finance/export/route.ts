import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { queryDues } from "@/lib/dues-query";
import { pick } from "@/lib/utils";

export const dynamic = "force-dynamic";
const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s || !s.perms.has("finance.view")) return new NextResponse("Forbidden", { status: 403 });
  const { t, locale } = await getI18n();
  const { rows } = await queryDues(Object.fromEntries(req.nextUrl.searchParams.entries()), 20000);
  const head = [t("s.code"), t("f.student"), t("s.phone"), t("s.guardian_phone"), t("f.installment"), t("e.program"), t("s.intake"), t("f.due_date"), t("c.amount"), t("f.paid_amount"), t("f.remaining"), t("c.status")];
  const data = rows.map((r) => [
    r.students.code, r.students.full_name_ar, r.students.phone, r.students.guardian_phone, pick(r, "name", locale),
    r.enrollments ? pick(r.enrollments.programs, "name", locale) : t(`f.kind_${r.kind}`), r.enrollments ? pick(r.enrollments.intakes, "name", locale) : "",
    r.due_date, r.amount, r.paid_amount, Number(r.amount) - Number(r.paid_amount), t(`f.st_${r.status}`),
  ]);
  const csv = "﻿" + [head, ...data].map((r) => r.map(cell).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="dues-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
