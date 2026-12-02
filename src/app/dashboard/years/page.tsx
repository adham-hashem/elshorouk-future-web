import { Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { fmtDate, money, pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { ActionButton } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { YearForm, IntakeForm } from "./forms";
import { deleteYear, deleteIntake } from "@/app/actions/setup";

export default async function YearsPage() {
  await requireStaff("years.manage");
  const { t, locale, settings } = await getI18n();
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const { data: years } = await admin().from("academic_years").select("*, intakes(*)").order("start_date", { ascending: false, nullsFirst: false });
  return (
    <div>
      <PageHeader title={t("y.title")} actions={<YearForm />} />
      <div className="space-y-5">
        {((years ?? []) as any[]).map((y) => (
          <div key={y.id} className={`card overflow-hidden ${y.is_current ? "ring-2 ring-primary/40" : ""}`}>
            <div className="flex flex-wrap items-center gap-3 p-4 border-b border-border">
              <h2 className="text-xl font-black" dir="ltr">{y.name}</h2>
              {y.is_current && <StatusBadge status="active" label={t("y.current")} />}
              <span className="text-sm text-muted">{fmtDate(y.start_date, locale)} → {fmtDate(y.end_date, locale)}</span>
              <div className="ms-auto flex gap-1">
                <IntakeForm yearId={y.id} />
                <YearForm year={y} />
                <ActionButton run={deleteYear.bind(null, y.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600"><Trash2 className="size-4" /></ActionButton>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-4">
              {(y.intakes ?? []).sort((a: any, b: any) => a.seq - b.seq).map((i: any) => (
                <div key={i.id} className="rounded-xl border border-border p-4 bg-bg/40">
                  <div className="flex items-center justify-between">
                    <p className="font-black">{pick(i, "name", locale)}</p>
                    <div className="flex">
                      <IntakeForm yearId={y.id} intake={i} />
                      <ActionButton run={deleteIntake.bind(null, i.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600"><Trash2 className="size-4" /></ActionButton>
                    </div>
                  </div>
                  <p className="text-xs text-muted mt-1">{fmtDate(i.start_date, locale)} → {fmtDate(i.end_date, locale)}</p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <span className="badge bg-primary/10 text-primary">{t("y.profile_fee")}: {money(i.profile_fee, locale, cur)}</span>
                    <StatusBadge status={i.is_open ? "active" : "cancelled"} label={i.is_open ? t("y.open") : t("c.inactive")} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!years?.length && <p className="card py-14 text-center text-muted">{t("y.none")}</p>}
      </div>
    </div>
  );
}
