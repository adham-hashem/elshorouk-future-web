import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { fmtDate, money, pick } from "@/lib/utils";
import { PrintBar } from "@/components/print-bar";
import { ActionButton } from "@/components/ui";
import { voidPayment } from "@/app/actions/finance";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireStaff();
  if (!(s.perms.has("finance.view") || s.perms.has("payments.confirm"))) notFound();
  const { t, locale, settings } = await getI18n();
  const { id } = await params;
  const db = admin();
  const { data } = await db.from("payments").select("*, students(id,full_name_ar,full_name_en,code,national_id,phone)").eq("id", id).maybeSingle();
  if (!data) notFound();
  const p = data as any;
  const instIds = (p.allocations ?? []).map((a: any) => a.installment_id);
  const [{ data: inst }, { data: rec }, { data: bal }, { data: order }] = await Promise.all([
    instIds.length ? db.from("installments").select("id,name_ar,name_en,enrollments(programs(name_ar,name_en))").in("id", instIds) : Promise.resolve({ data: [] }),
    p.received_by ? db.from("profiles").select("full_name").eq("id", p.received_by).maybeSingle() : Promise.resolve({ data: null }),
    db.from("student_balances").select("*").eq("student_id", p.student_id).maybeSingle(),
    p.order_id ? db.from("payment_orders").select("number").eq("id", p.order_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const st = p.students;

  return (
    <div>
      <PrintBar />
      <div className="max-w-2xl mx-auto bg-white text-black rounded-2xl border border-gray-200 shadow-sm p-8 relative overflow-hidden print:border-0 print:shadow-none">
        {p.voided && (
          <div className="absolute inset-0 grid place-items-center pointer-events-none">
            <span className="text-7xl font-black text-rose-600/25 -rotate-12 border-8 border-rose-600/25 px-6 rounded-2xl">{t("f.voided")}</span>
          </div>
        )}
        <div className="flex items-center justify-between border-b-2 border-black pb-4">
          <div>
            <p className="text-lg font-black">{settings.site.name_ar}</p>
            <p className="text-gray-600 text-sm">{settings.site.name_en}</p>
            {settings.site.phone && <p className="text-xs text-gray-500" dir="ltr">{settings.site.phone}</p>}
          </div>
          {settings.site.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.site.logo_url} alt="" className="h-16" />
          )}
        </div>
        <div className="flex items-center justify-between my-5">
          <h1 className="text-2xl font-black">{t("f.receipt")}</h1>
          <div className="text-end text-sm">
            <p>{t("f.receipt_no")}: <b className="font-mono text-lg">#{p.receipt_no}</b></p>
            <p className="text-gray-600">{fmtDate(p.received_at, locale, true)}</p>
            {(order as any)?.number && <p className="text-gray-600">{t("f.order_no")}: #{(order as any).number}</p>}
          </div>
        </div>
        <table className="w-full text-sm mb-5">
          <tbody>
            <tr><td className="py-1 text-gray-500 w-40">{t("f.student")}</td><td className="font-bold">{st.full_name_ar} {st.full_name_en && <span className="text-gray-500 font-normal">/ {st.full_name_en}</span>}</td></tr>
            <tr><td className="py-1 text-gray-500">{t("s.code")}</td><td className="font-bold">{st.code}</td></tr>
            <tr><td className="py-1 text-gray-500">{t("s.national_id")}</td><td className="font-bold font-mono">{st.national_id}</td></tr>
            <tr><td className="py-1 text-gray-500">{t("f.method")}</td><td className="font-bold">{t(`f.m_${p.method}`)} {p.reference && <span dir="ltr">({p.reference})</span>}</td></tr>
          </tbody>
        </table>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-gray-100"><th className="border border-gray-300 p-2 text-start">{t("f.paid_items")}</th><th className="border border-gray-300 p-2 text-start">{t("c.amount")}</th></tr>
          </thead>
          <tbody>
            {(p.allocations ?? []).map((a: any) => {
              const it = ((inst ?? []) as any[]).find((i) => i.id === a.installment_id);
              return (
                <tr key={a.installment_id}>
                  <td className="border border-gray-300 p-2">{it ? `${pick(it, "name", locale)}${it.enrollments ? ` — ${pick(it.enrollments.programs, "name", locale)}` : ""}` : "—"}</td>
                  <td className="border border-gray-300 p-2 font-bold">{money(a.amount, locale, cur)}</td>
                </tr>
              );
            })}
            <tr className="bg-gray-50">
              <td className="border border-gray-300 p-2 font-black">{t("c.total")}</td>
              <td className="border border-gray-300 p-2 font-black text-lg">{money(p.amount, locale, cur)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-4 text-sm">{t("f.remaining")}:<b>{money((bal as any)?.remaining ?? 0, locale, cur)}</b></p>
        {p.notes && <p className="mt-2 text-sm text-gray-600">{t("c.notes")}: {p.notes}</p>}
        {p.voided && <p className="mt-2 text-sm text-rose-600 font-bold">{t("f.void_reason")}: {p.void_reason ?? "—"}</p>}
        <div className="mt-10 flex justify-between text-sm">
          <div><p className="text-gray-500">{t("f.received_by")}</p><p className="font-bold">{(rec as any)?.full_name ?? "—"}</p></div>
          <div className="text-center"><p className="text-gray-500">{t("f.signature")}</p><p className="mt-6 border-t border-gray-400 w-40" /></div>
        </div>
        <p className="mt-6 text-center text-xs text-gray-500">{pick(settings.finance as any, "receipt_note", locale)}</p>
      </div>
      <div className="max-w-2xl mx-auto flex justify-between mt-4 no-print">
        <Link href={`/dashboard/students/${st.id}?tab=finance`} className="btn-outline btn-sm">{t("s.profile")}</Link>
        {!p.voided && s.perms.has("payments.void") && (
          <ActionButton run={voidPayment.bind(null, id)} prompt={t("f.void_reason")} className="btn-danger btn-sm"><Ban className="size-4" />{t("f.void")}</ActionButton>
        )}
      </div>
    </div>
  );
}
