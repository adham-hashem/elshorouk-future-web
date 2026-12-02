import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { searchStudents, filterOptions } from "@/lib/students-query";
import { ageFrom, pick } from "@/lib/utils";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s || !s.perms.has("students.view")) return new NextResponse("Forbidden", { status: 403 });
  const { t, locale } = await getI18n();
  const f = Object.fromEntries(req.nextUrl.searchParams.entries());
  delete (f as any).page;
  const [{ students }, opts] = await Promise.all([searchStudents(f, 10000), filterOptions()]);
  const fin = s.perms.has("finance.view");
  const fields = opts.fields;

  const head = [
    t("s.code"), t("s.name_ar"), t("s.name_en"), t("s.national_id"), t("s.birth_date"), t("s.age"), t("s.gender"),
    t("s.phone"), t("s.guardian_name"), t("s.guardian_phone"), t("s.email"), t("s.address"), t("s.qualification"),
    t("s.intake"), t("d.programs"), t("s.status"), ...fields.map((x) => pick(x, "label", locale)),
    ...(fin ? [t("f.total_due"), t("f.total_paid"), t("f.remaining"), t("f.overdue")] : []), t("c.created_at"),
  ];
  const rows = students.map((st) => [
    st.code, st.full_name_ar, st.full_name_en, `'${st.national_id}`, st.birth_date, ageFrom(st.birth_date),
    st.gender ? t(`s.${st.gender}`) : "", st.phone, st.guardian_name, st.guardian_phone, st.email, st.address, st.qualification,
    st.intakes ? pick(st.intakes, "name", locale) : "", st.programs.map((p: any) => pick(p, "name", locale)).join(" | "),
    t(`s.st_${st.status}`), ...fields.map((x) => st.custom_data?.[x.key] ?? ""),
    ...(fin ? [st.balance.total_due, st.balance.total_paid, st.balance.remaining, st.balance.overdue] : []),
    String(st.created_at).slice(0, 10),
  ]);
  const csv = "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="students-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
