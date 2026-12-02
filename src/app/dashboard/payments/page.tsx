import Link from "next/link";
import { redirect } from "next/navigation";
import { Pagination } from "@/components/pagination";
import { Receipt, Filter } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { fmtDate, money } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { StatusBadge } from "@/components/badges";

type SP = { from?: string; to?: string; method?: string; q?: string; page?: string };
const SIZE = 30;

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff();
  if (!(s.perms.has("finance.view") || s.perms.has("payments.confirm"))) redirect("/dashboard");
  const { t, locale, settings } = await getI18n();
  const f = await searchParams;
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const db = admin();
  const page = Math.max(1, Number(f.page) || 1);
  let q = db.from("payments").select("*, students!inner(id,full_name_ar,full_name_en,code)", { count: "exact" }).order("received_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
  if (f.from) q = q.gte("received_at", f.from);
  if (f.to) q = q.lte("received_at", `${f.to}T23:59:59`);
  if (f.method) q = q.eq("method", f.method);
  if (f.q) {
    const term = f.q.trim().replace(/[%,()\_]/g, "");
    if (/^\d+$/.test(term)) q = q.eq("receipt_no", Number(term));
    else q = q.or(`full_name_ar.ilike.%${term}%,code.ilike.%${term}%`, { referencedTable: "students" });
  }
  const { data, count } = await q;
  const rows = (data ?? []) as any[];
  const ids = [...new Set(rows.map((r) => r.received_by).filter(Boolean))];
  const { data: people } = ids.length ? await db.from("profiles").select("id,full_name").in("id", ids) : { data: [] };
  const who = (id?: string) => ((people ?? []) as any[]).find((p) => p.id === id)?.full_name ?? "—";
  const total = rows.filter((r) => !r.voided).reduce((a, r) => a + Number(r.amount), 0);

  return (
    <div>
      <PageHeader title={t("d.payments")} subtitle={`${count ?? 0} · ${t("c.page")}: ${money(total, locale, cur)}`} />
      <form className="card p-4 mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end no-print">
        <div>
          <label className="label">{t("c.search")}</label>
          <input name="q" defaultValue={f.q} className="input" placeholder={`${t("c.name")} / ${t("f.receipt_no")}`} />
        </div>
        <div><label className="label">{t("c.from")}</label><input type="date" name="from" defaultValue={f.from} className="input" /></div>
        <div><label className="label">{t("c.to")}</label><input type="date" name="to" defaultValue={f.to} className="input" /></div>
        <div>
          <label className="label">{t("f.method")}</label>
          <select name="method" defaultValue={f.method ?? ""} className="input">
            <option value="">{t("c.all")}</option>
            {["cash", "card", "bank_transfer", "wallet", "other"].map((m) => <option key={m} value={m}>{t(`f.m_${m}`)}</option>)}
          </select>
        </div>
        <button className="btn-primary"><Filter className="size-4" />{t("c.filter")}</button>
      </form>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr><th>{t("f.receipt_no")}</th><th>{t("f.student")}</th><th>{t("c.amount")}</th><th>{t("f.method")}</th><th>{t("f.reference")}</th><th>{t("c.date")}</th><th>{t("f.received_by")}</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className={p.voided ? "opacity-60" : ""}>
                  <td className="font-mono font-black">#{p.receipt_no} {p.voided && <StatusBadge status="cancelled" label={t("f.voided")} />}</td>
                  <td>
                    <Link href={`/dashboard/students/${p.students.id}?tab=finance`} className="font-bold hover:text-primary">{locale === "en" && p.students.full_name_en ? p.students.full_name_en : p.students.full_name_ar}</Link>
                    <div className="text-xs text-muted">{p.students.code}</div>
                  </td>
                  <td className={`font-black ${p.voided ? "line-through" : "text-emerald-600"}`}>{money(p.amount, locale, cur)}</td>
                  <td>{t(`f.m_${p.method}`)}</td>
                  <td className="text-xs" dir="ltr">{p.reference ?? ""}</td>
                  <td className="text-xs whitespace-nowrap">{fmtDate(p.received_at, locale, true)}</td>
                  <td className="text-xs">{who(p.received_by)}</td>
                  <td><Link href={`/dashboard/payments/${p.id}`} className="btn-ghost btn-sm"><Receipt className="size-4" /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="py-14 text-center text-muted">{t("f.no_payments")}</p>}
        <Pagination page={page} total={count ?? 0} size={SIZE} params={{ q: f.q, from: f.from, to: f.to, method: f.method }} t={t} />
      </div>
    </div>
  );
}
