import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { studentDocUrls } from "@/lib/docs";
import { filterOptions } from "@/lib/students-query";
import { ageFrom, fmtDate, money, pick } from "@/lib/utils";
import { PrintBar } from "@/components/print-bar";

export default async function PrintStudent({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff("students.view");
  const { t, locale, settings } = await getI18n();
  const { id } = await params;
  const db = admin();
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const [{ data: st }, { data: bal }, { data: en }, { data: inst }, opts] = await Promise.all([
    db.from("students").select("*, intakes(name_ar,name_en,academic_years(name))").eq("id", id).maybeSingle(),
    db.from("student_balances").select("*").eq("student_id", id).maybeSingle(),
    db.from("enrollments").select("*, programs(name_ar,name_en)").eq("student_id", id).neq("status", "cancelled"),
    db.from("installments").select("*").eq("student_id", id).order("kind", { ascending: false }).order("due_date").order("seq"),
    filterOptions(),
  ]);
  if (!st) notFound();
  const student = st as any;
  const b = (bal ?? {}) as any;
  const docs = s.perms.has("students.documents") ? await studentDocUrls(student, []) : {};
  const fin = s.perms.has("finance.view");
  const R = ({ k, v }: { k: string; v: any }) => (
    <tr><td className="py-1.5 pe-4 text-gray-500 w-44">{k}</td><td className="py-1.5 font-bold">{v || "—"}</td></tr>
  );
  return (
    <div className="bg-white text-black min-h-screen">
      <PrintBar />
      <div className="max-w-[800px] mx-auto p-8 text-sm">
        <div className="flex items-center justify-between border-b-2 border-black pb-4">
          <div>
            <p className="text-xl font-black">{settings.site.name_ar}</p>
            <p className="text-gray-600">{settings.site.name_en}</p>
          </div>
          {settings.site.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.site.logo_url} alt="" className="h-16" />
          )}
        </div>
        <h1 className="text-center text-2xl font-black my-5">{t("s.profile")}</h1>
        <div className="flex gap-6">
          <table className="flex-1">
            <tbody>
              <R k={t("s.code")} v={student.code} />
              <R k={t("s.name_ar")} v={student.full_name_ar} />
              <R k={t("s.name_en")} v={student.full_name_en} />
              <R k={t("s.national_id")} v={student.national_id} />
              <R k={t("s.birth_date")} v={`${fmtDate(student.birth_date, locale)} (${ageFrom(student.birth_date) ?? "—"} ${t("s.years_old")})`} />
              <R k={t("s.gender")} v={student.gender ? t(`s.${student.gender}`) : ""} />
              <R k={t("s.phone")} v={student.phone} />
              <R k={t("s.guardian_phone")} v={`${student.guardian_phone ?? ""} ${student.guardian_name ? `(${student.guardian_name})` : ""}`} />
              <R k={t("s.email")} v={student.email} />
              <R k={t("s.address")} v={student.address} />
              <R k={t("s.qualification")} v={student.qualification} />
              <R k={t("s.intake")} v={student.intakes ? `${pick(student.intakes, "name", locale)} · ${student.intakes.academic_years?.name}` : ""} />
              <R k={t("s.status")} v={t(`s.st_${student.status}`)} />
              {opts.fields.filter((f) => !["image", "file"].includes(f.type)).map((f) => (
                <R key={f.id} k={pick(f, "label", locale)} v={f.type === "checkbox" ? (student.custom_data?.[f.key] ? t("c.yes") : t("c.no")) : student.custom_data?.[f.key]} />
              ))}
            </tbody>
          </table>
          <div className="w-32 h-40 border-2 border-gray-300 shrink-0 overflow-hidden">
            {docs.photo_path && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={docs.photo_path} alt="" className="size-full object-cover" />
            )}
          </div>
        </div>
        <h2 className="font-black text-lg mt-6 mb-2">{t("e.title")}</h2>
        <p>{((en ?? []) as any[]).map((e) => pick(e.programs, "name", locale)).join(" ، ") || "—"}</p>
        {fin && (
          <>
            <h2 className="font-black text-lg mt-6 mb-2">{t("e.installments")}</h2>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-gray-100">
                  {[t("f.installment"), t("f.due_date"), t("c.amount"), t("f.paid_amount"), t("f.remaining"), t("c.status")].map((h) => <th key={h} className="border border-gray-300 p-2 text-start">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {((inst ?? []) as any[]).map((i) => (
                  <tr key={i.id}>
                    <td className="border border-gray-300 p-2">{pick(i, "name", locale)}</td>
                    <td className="border border-gray-300 p-2">{fmtDate(i.due_date, locale)}</td>
                    <td className="border border-gray-300 p-2">{money(i.amount, locale)}</td>
                    <td className="border border-gray-300 p-2">{money(i.paid_amount, locale)}</td>
                    <td className="border border-gray-300 p-2">{money(Number(i.amount) - Number(i.paid_amount), locale)}</td>
                    <td className="border border-gray-300 p-2">{t(`f.st_${i.status}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="border p-2"><p className="text-gray-500">{t("f.total_due")}</p><b>{money(b.total_due, locale, cur)}</b></div>
              <div className="border p-2"><p className="text-gray-500">{t("f.total_paid")}</p><b>{money(b.total_paid, locale, cur)}</b></div>
              <div className="border p-2"><p className="text-gray-500">{t("f.remaining")}</p><b>{money(b.remaining, locale, cur)}</b></div>
            </div>
          </>
        )}
        <p className="mt-10 text-xs text-gray-500">{fmtDate(new Date(), locale, true)}</p>
      </div>
    </div>
  );
}
