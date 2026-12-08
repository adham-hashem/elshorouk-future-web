import Link from "next/link";
import { Download, FileArchive, Filter, UserPlus, X } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { searchStudents, filterOptions, PAGE_SIZE, type StudentFilters } from "@/lib/students-query";
import { ageFrom, fmtDate, money, pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { StatusBadge } from "@/components/badges";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<StudentFilters> }) {
  const s = await requireStaff("students.view");
  const { t, locale, settings } = await getI18n();
  const f = await searchParams;
  const fin = s.perms.has("finance.view");
  const [{ students, total, page }, opts] = await Promise.all([searchStudents(f), filterOptions()]);
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const listFields = opts.fields.filter((x) => x.show_in_list);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (extra: Record<string, string | number>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...extra })) if (v !== undefined && v !== "") p.set(k, String(v));
    return p.toString();
  };
  const active = Object.entries(f).some(([k, v]) => k !== "page" && v);

  return (
    <div>
      <PageHeader
        title={t("s.title")}
        subtitle={`${total} ${t("s.count")}`}
        actions={
          <>
            <a href={`/dashboard/students/export?${qs({})}`} className="btn-outline"><Download className="size-4" />{t("c.export")}</a>
            <a href={`/dashboard/students/export-zip?${qs({})}`} className="btn-outline"><FileArchive className="size-4" />{t("c.export_zip")}</a>
            {s.perms.has("students.create") && <Link href="/dashboard/students/new" className="btn-primary"><UserPlus className="size-4" />{t("s.new")}</Link>}
          </>
        }
      />

      <form className="card p-4 mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 items-end no-print">
        <div className="sm:col-span-2">
          <label className="label">{t("c.search")}</label>
          <input name="q" defaultValue={f.q} className="input" placeholder={t("c.search_ph")} />
        </div>
        <div>
          <label className="label">{t("e.program")}</label>
          <select name="program" defaultValue={f.program ?? ""} className="input">
            <option value="">{t("s.all_programs")}</option>
            {opts.programs.map((p) => <option key={p.id} value={p.id}>{pick(p, "name", locale)}</option>)}
          </select>
        </div>
        <div>
          <label className="label">{t("y.title")}</label>
          <select name="year" defaultValue={f.year ?? ""} className="input">
            <option value="">{t("s.all_years")}</option>
            {opts.years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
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
          <label className="label">{t("s.status")}</label>
          <select name="status" defaultValue={f.status ?? ""} className="input">
            <option value="">{t("c.all")}</option>
            {["active", "suspended", "graduated", "withdrawn"].map((x) => <option key={x} value={x}>{t(`s.st_${x}`)}</option>)}
          </select>
        </div>
        {fin && (
          <>
            <div>
              <label className="label">{t("s.pay_state")}</label>
              <select name="pay" defaultValue={f.pay ?? ""} className="input">
                <option value="">{t("c.all")}</option>
                <option value="fully_paid">{t("s.fully_paid")}</option>
                <option value="remaining">{t("s.has_remaining")}</option>
                <option value="overdue">{t("s.has_overdue")}</option>
                <option value="profile_fee_unpaid">{t("s.profile_fee_unpaid")}</option>
                <option value="no_dues">{t("f.no_dues")}</option>
              </select>
            </div>
            <div>
              <label className="label">{t("s.inst_no")}</label>
              <select name="inst" defaultValue={f.inst ?? ""} className="input">
                <option value="">{t("c.all")}</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <label className="label">{t("s.inst_state")}</label>
              <select name="inst_state" defaultValue={f.inst_state ?? ""} className="input">
                <option value="">{t("c.all")}</option>
                <option value="paid">{t("s.paid_it")}</option>
                <option value="unpaid">{t("s.not_paid_it")}</option>
                <option value="partial">{t("f.st_partial")}</option>
                <option value="overdue">{t("f.overdue")}</option>
              </select>
            </div>
          </>
        )}
        <div className="flex gap-2">
          <button className="btn-primary flex-1"><Filter className="size-4" />{t("c.filter")}</button>
          {active && <Link href="/dashboard/students" className="btn-outline" title={t("c.reset")}><X className="size-4" /></Link>}
        </div>
      </form>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>{t("c.name")}</th>
                <th>{t("s.national_id")}</th>
                <th>{t("c.phone")}</th>
                <th>{t("d.programs")}</th>
                <th>{t("s.intake")}</th>
                {listFields.map((x) => <th key={x.id}>{pick(x, "label", locale)}</th>)}
                {fin && <th>{t("f.total_due")}</th>}
                {fin && <th>{t("f.remaining")}</th>}
                <th>{t("s.status")}</th>
                <th>{t("s.last_activity")}</th>
              </tr>
            </thead>
            <tbody>
              {students.map((st) => (
                <tr key={st.id}>
                  <td>
                    <Link href={`/dashboard/students/${st.id}`} className="flex items-center gap-3 font-bold hover:text-primary">
                      <span className="size-9 rounded-full bg-gradient-to-br from-primary to-secondary text-white grid place-items-center text-sm shrink-0">
                        {st.full_name_ar.trim().charAt(0)}
                      </span>
                      <span>
                        <span className="block">{locale === "en" && st.full_name_en ? st.full_name_en : st.full_name_ar}</span>
                        <span className="block text-xs text-muted font-normal">{st.code} · {ageFrom(st.birth_date) ?? "—"} {t("s.years_old")}</span>
                      </span>
                    </Link>
                  </td>
                  <td dir="ltr" className="text-start font-mono text-xs">{st.national_id}</td>
                  <td dir="ltr" className="text-start">{st.phone}</td>
                  <td className="max-w-56">
                    <div className="flex flex-wrap gap-1">
                      {st.programs.map((p: any, i: number) => <span key={i} className="badge bg-primary/10 text-primary">{pick(p, "name", locale)}</span>)}
                    </div>
                  </td>
                  <td className="whitespace-nowrap">{st.intakes ? pick(st.intakes, "name", locale) : "—"}</td>
                  {listFields.map((x) => (
                    <td key={x.id}>{x.type === "checkbox" ? (st.custom_data?.[x.key] ? "✓" : "—") : ["image", "file"].includes(x.type) ? (st.custom_data?.[x.key] ? "📎" : "—") : String(st.custom_data?.[x.key] ?? "—")}</td>
                  ))}
                  {fin && <td className="whitespace-nowrap">{money(st.balance.total_due, locale, cur)}</td>}
                  {fin && (
                    <td className="whitespace-nowrap">
                      {Number(st.balance.remaining) > 0 ? (
                        <span className={Number(st.balance.overdue) > 0 ? "text-rose-600 font-bold" : "font-bold text-amber-600"}>{money(st.balance.remaining, locale, cur)}</span>
                      ) : Number(st.balance.total_due) > 0 ? (
                        <StatusBadge status="paid" label={t("s.fully_paid")} />
                      ) : "—"}
                    </td>
                  )}
                  <td><StatusBadge status={st.status} label={t(`s.st_${st.status}`)} /></td>
                  <td className="text-xs text-muted whitespace-nowrap">
                    <span className="block">{st.last_activity ?? "—"}</span>
                    {fmtDate(st.last_activity_at, locale, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {students.length === 0 && <p className="py-14 text-center text-muted">{t("c.no_results")}</p>}
        {pages > 1 && (
          <div className="flex items-center justify-between p-4 border-t border-border text-sm">
            <span className="text-muted">{t("c.page")} {page} {t("c.of")} {pages}</span>
            <div className="flex gap-2">
              {page > 1 && <Link className="btn-outline btn-sm" href={`?${qs({ page: page - 1 })}`}>{t("c.prev")}</Link>}
              {page < pages && <Link className="btn-outline btn-sm" href={`?${qs({ page: page + 1 })}`}>{t("c.next")}</Link>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
