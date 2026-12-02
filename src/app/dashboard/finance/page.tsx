import Link from "next/link";
import { Download, Filter, X } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { queryDues, DUES_PAGE, type DuesFilters } from "@/lib/dues-query";
import { filterOptions } from "@/lib/students-query";
import { fmtDate, money, pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { StatusBadge } from "@/components/badges";
import { Pagination } from "@/components/pagination";
import { OrderButton } from "@/components/finance-forms";

export default async function FinancePage({ searchParams }: { searchParams: Promise<DuesFilters> }) {
  const s = await requireStaff("finance.view");
  const { t, locale, settings } = await getI18n();
  const f = await searchParams;
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const [{ rows, totals, count, page }, opts] = await Promise.all([queryDues(f), filterOptions()]);
  const today = new Date().toISOString().slice(0, 10);
  const qs = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  const active = Object.entries(f).some(([k, v]) => k !== "page" && v);

  return (
    <div>
      <PageHeader
        title={t("d.finance")}
        subtitle={`${count} · ${t("c.total")} ${money(totals.amount, locale, cur)} · ${t("f.total_paid")} ${money(totals.paid, locale, cur)} · ${t("f.remaining")} ${money(totals.amount - totals.paid, locale, cur)}`}
        actions={<a href={`/dashboard/finance/export?${qs}`} className="btn-outline"><Download className="size-4" />{t("c.export")}</a>}
      />
      <form className="card p-4 mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 items-end no-print">
        <div className="sm:col-span-2 xl:col-span-1">
          <label className="label">{t("c.search")}</label>
          <input name="q" defaultValue={f.q} className="input" placeholder={`${t("c.name")} / ${t("s.code")}`} />
        </div>
        <div>
          <label className="label">{t("e.program")}</label>
          <select name="program" defaultValue={f.program ?? ""} className="input">
            <option value="">{t("s.all_programs")}</option>
            {opts.programs.map((p) => <option key={p.id} value={p.id}>{pick(p, "name", locale)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t("s.intake")}</label>
          <select name="intake" defaultValue={f.intake ?? ""} className="input">
            <option value="">{t("s.all_intakes")}</option>
            {opts.intakes.map((i) => <option key={i.id} value={i.id}>{pick(i, "name", locale)} — {i.academic_years?.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t("s.inst_no")}</label>
          <select name="seq" defaultValue={f.seq ?? ""} className="input">
            <option value="">{t("c.all")}</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t("f.kind")}</label>
          <select name="kind" defaultValue={f.kind ?? ""} className="input">
            <option value="">{t("c.all")}</option>
            <option value="program">{t("f.kind_program")}</option>
            <option value="profile_fee">{t("f.kind_profile_fee")}</option>
            <option value="other">{t("f.kind_other")}</option>
          </select>
        </div>
        <div>
          <label className="label">{t("c.status")}</label>
          <select name="status" defaultValue={f.status ?? ""} className="input">
            <option value="">{t("c.all")}</option>
            <option value="open">{t("f.st_unpaid")} + {t("f.st_partial")}</option>
            <option value="paid">{t("f.st_paid")}</option>
            <option value="partial">{t("f.st_partial")}</option>
            <option value="unpaid">{t("f.st_unpaid")}</option>
          </select>
        </div>
        <div>
          <label className="label">{t("f.due_date")} — {t("c.from")}</label>
          <input type="date" name="from" defaultValue={f.from} className="input" />
        </div>
        <div>
          <label className="label">{t("c.to")}</label>
          <input type="date" name="to" defaultValue={f.to} className="input" />
        </div>
        <label className="flex items-center gap-2 font-bold text-sm h-11">
          <input type="checkbox" name="overdue" value="1" defaultChecked={!!f.overdue} className="size-4" /> {t("f.overdue_only")}
        </label>
        <div className="flex gap-2">
          <button className="btn-primary flex-1"><Filter className="size-4" />{t("c.filter")}</button>
          {active && <Link href="/dashboard/finance" className="btn-outline"><X className="size-4" /></Link>}
        </div>
      </form>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr><th>{t("f.student")}</th><th>{t("f.installment")}</th><th>{t("e.program")}</th><th>{t("f.due_date")}</th><th>{t("c.amount")}</th><th>{t("f.paid_amount")}</th><th>{t("f.remaining")}</th><th>{t("c.status")}</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const overdue = r.status !== "paid" && r.due_date && r.due_date < today;
                const rem = Number(r.amount) - Number(r.paid_amount);
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/dashboard/students/${r.students.id}?tab=finance`} className="font-bold hover:text-primary">
                        {locale === "en" && r.students.full_name_en ? r.students.full_name_en : r.students.full_name_ar}
                      </Link>
                      <div className="text-xs text-muted">{r.students.code} · <span dir="ltr">{r.students.phone}</span></div>
                    </td>
                    <td className="font-semibold">{pick(r, "name", locale)}</td>
                    <td className="text-muted text-xs">{r.enrollments ? `${pick(r.enrollments.programs, "name", locale)} · ${pick(r.enrollments.intakes, "name", locale)}` : t(`f.kind_${r.kind}`)}</td>
                    <td className={overdue ? "text-rose-600 font-bold whitespace-nowrap" : "whitespace-nowrap"}>{fmtDate(r.due_date, locale)}</td>
                    <td>{money(r.amount, locale)}</td>
                    <td className="text-emerald-600">{money(r.paid_amount, locale)}</td>
                    <td className="font-bold">{money(rem, locale)}</td>
                    <td><StatusBadge status={overdue ? "overdue" : r.status} label={overdue ? t("f.overdue") : t(`f.st_${r.status}`)} /></td>
                    <td>
                      {rem > 0 && s.perms.has("orders.create") && (
                        <OrderButton studentId={r.students.id} items={[{ ...r, amount: Number(r.amount), paid_amount: Number(r.paid_amount) }]} label={t("f.order")} />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="py-14 text-center text-muted">{t("c.no_results")}</p>}
        <Pagination page={page} total={count} size={DUES_PAGE} params={Object.fromEntries(Object.entries(f).filter(([k]) => k !== "page")) as Record<string, string>} t={t} />
      </div>
    </div>
  );
}
