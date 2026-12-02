import { Info } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { studentDocUrls } from "@/lib/docs";
import { ageFrom, cn, fmtDate, money, pick } from "@/lib/utils";
import { StatusBadge } from "@/components/badges";
import { ChangePasswordForm } from "@/components/change-password";

export default async function PortalPage() {
  const s = (await getSession())!;
  const { t, locale, settings } = await getI18n();
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const db = admin();
  const { data: st } = await db.from("students").select("*, intakes(name_ar,name_en)").eq("user_id", s.user.id).maybeSingle();
  const { data: notes } = await db.from("notifications").select("*").eq("user_id", s.user.id).order("created_at", { ascending: false }).limit(20);
  if (!st)
    return (
      <div className="card p-10 text-center text-muted font-bold">{t("po.no_student")}</div>
    );
  const student = st as any;
  const [{ data: bal }, { data: en }, { data: inst }, { data: pays }, { data: orders }, docs] = await Promise.all([
    db.from("student_balances").select("*").eq("student_id", student.id).maybeSingle(),
    db.from("enrollments").select("*, programs(name_ar,name_en), intakes(name_ar,name_en)").eq("student_id", student.id).neq("status", "cancelled"),
    db.from("installments").select("*").eq("student_id", student.id).order("kind", { ascending: false }).order("due_date").order("seq"),
    db.from("payments").select("*").eq("student_id", student.id).eq("voided", false).order("received_at", { ascending: false }),
    db.from("payment_orders").select("*").eq("student_id", student.id).eq("status", "pending"),
    studentDocUrls(student, []),
  ]);
  const b = (bal ?? {}) as any;
  const today = new Date().toISOString().slice(0, 10);
  const enMap = new Map(((en ?? []) as any[]).map((e) => [e.id, e]));

  return (
    <div className="space-y-5">
      <div className="card overflow-hidden">
        <div className="h-20 bg-gradient-to-l from-primary to-secondary/80" />
        <div className="px-5 pb-5 -mt-10 flex flex-wrap items-end gap-4">
          <div className="size-24 rounded-2xl border-4 border-surface bg-surface overflow-hidden shadow">
            {docs.photo_path ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={docs.photo_path} alt="" className="size-full object-cover" />
            ) : (
              <div className="size-full grid place-items-center bg-gradient-to-br from-primary to-secondary text-white text-3xl font-black">{student.full_name_ar.charAt(0)}</div>
            )}
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-black">{locale === "en" && student.full_name_en ? student.full_name_en : student.full_name_ar}</h1>
            <p className="text-sm text-muted">{student.code} · {student.intakes ? pick(student.intakes, "name", locale) : ""} · {ageFrom(student.birth_date)} {t("s.years_old")}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 border-t border-border">
          {[[t("f.total_due"), b.total_due, ""], [t("f.total_paid"), b.total_paid, "text-emerald-600"], [t("f.remaining"), b.remaining, "text-amber-600"], [t("f.overdue"), b.overdue, "text-rose-600"]].map(([l, v, c], i) => (
            <div key={i} className="p-4 text-center border-e border-border last:border-e-0">
              <p className="text-xs text-muted font-semibold">{l}</p>
              <p className={cn("text-lg font-black", c as string)}>{money(v as number, locale, cur)}</p>
            </div>
          ))}
        </div>
      </div>

      {((orders ?? []) as any[]).length > 0 && (
        <div className="card p-4 border-amber-400/60 bg-amber-500/10">
          {((orders ?? []) as any[]).map((o) => (
            <p key={o.id} className="font-bold">{t("f.order")} #{o.number}: {money(o.amount, locale, cur)} — {t("f.o_pending")}</p>
          ))}
          <p className="text-sm mt-1 flex items-center gap-1"><Info className="size-4" />{t("po.pay_hint")}</p>
        </div>
      )}

      <div className="card p-5">
        <h2 className="font-black mb-3">{t("po.my_programs")}</h2>
        <div className="flex flex-wrap gap-2">
          {((en ?? []) as any[]).map((e) => (
            <span key={e.id} className="badge bg-primary/10 text-primary text-sm px-3 py-1.5">{pick(e.programs, "name", locale)} · {pick(e.intakes, "name", locale)}</span>
          ))}
          {!en?.length && <p className="text-muted text-sm">{t("e.none")}</p>}
        </div>
      </div>

      <div className="card overflow-hidden">
        <h2 className="font-black p-4">{t("po.my_dues")}</h2>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>{t("f.installment")}</th><th>{t("e.program")}</th><th>{t("f.due_date")}</th><th>{t("c.amount")}</th><th>{t("f.paid_amount")}</th><th>{t("f.remaining")}</th><th>{t("c.status")}</th></tr></thead>
            <tbody>
              {((inst ?? []) as any[]).map((i) => {
                const overdue = i.status !== "paid" && i.due_date && i.due_date < today;
                return (
                  <tr key={i.id}>
                    <td className="font-bold">{pick(i, "name", locale)}</td>
                    <td className="text-muted">{i.enrollment_id ? pick(enMap.get(i.enrollment_id)?.programs, "name", locale) : t(`f.kind_${i.kind}`)}</td>
                    <td>{fmtDate(i.due_date, locale)}</td>
                    <td>{money(i.amount, locale)}</td>
                    <td className="text-emerald-600">{money(i.paid_amount, locale)}</td>
                    <td className="font-bold">{money(Number(i.amount) - Number(i.paid_amount), locale)}</td>
                    <td><StatusBadge status={overdue ? "overdue" : i.status} label={overdue ? t("f.overdue") : t(`f.st_${i.status}`)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!inst?.length && <p className="py-8 text-center text-muted">{t("f.no_dues")}</p>}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="card overflow-hidden">
          <h2 className="font-black p-4">{t("po.my_payments")}</h2>
          <table className="table">
            <thead><tr><th>{t("f.receipt_no")}</th><th>{t("c.date")}</th><th>{t("c.amount")}</th></tr></thead>
            <tbody>
              {((pays ?? []) as any[]).map((p) => (
                <tr key={p.id}><td className="font-mono">#{p.receipt_no}</td><td>{fmtDate(p.received_at, locale, true)}</td><td className="font-bold text-emerald-600">{money(p.amount, locale, cur)}</td></tr>
              ))}
            </tbody>
          </table>
          {!pays?.length && <p className="py-8 text-center text-muted">{t("f.no_payments")}</p>}
        </div>
        <div id="notifications" className="card overflow-hidden">
          <h2 className="font-black p-4">{t("d.notifications")}</h2>
          <ul className="divide-y divide-border">
            {((notes ?? []) as any[]).map((n) => (
              <li key={n.id} className="px-4 py-3">
                <p className="font-bold text-sm">{pick(n, "title", locale)}</p>
                <p className="text-xs text-muted">{pick(n, "body", locale)} · {fmtDate(n.created_at, locale, true)}</p>
              </li>
            ))}
          </ul>
          {!notes?.length && <p className="py-8 text-center text-muted">{t("d.no_notifications")}</p>}
        </div>
      </div>
      <div className="max-w-xl"><ChangePasswordForm /></div>
    </div>
  );
}
