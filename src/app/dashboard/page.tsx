import { roleLabel } from "@/lib/roles";
import Link from "next/link";
import { Users, UserPlus, Wallet, AlertTriangle, FileCheck2, Inbox, TrendingUp, CalendarCheck } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { fmtDate, money, pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";

export default async function Overview({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const s = await requireStaff();
  const { t, locale, settings } = await getI18n();
  const sp = await searchParams;
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const db = admin();
  const [{ data: stats }, { data: activity }] = await Promise.all([
    db.rpc("dashboard_stats"),
    s.perms.has("students.view")
      ? db.from("students").select("id,full_name_ar,full_name_en,code,last_activity,last_activity_at").order("last_activity_at", { ascending: false }).limit(10)
      : Promise.resolve({ data: [] as any[] }),
  ]);
  const st = (stats ?? {}) as any;
  const fin = s.perms.has("finance.view");

  const cards = [
    { show: true, label: t("d.stat_students"), value: st.students ?? 0, I: Users, c: "from-blue-500 to-indigo-600", href: "/dashboard/students" },
    { show: true, label: t("d.stat_new_month"), value: st.new_month ?? 0, I: UserPlus, c: "from-violet-500 to-fuchsia-600", href: "/dashboard/students" },
    { show: fin, label: t("d.stat_collected"), value: money(st.collected, locale, cur), I: Wallet, c: "from-emerald-500 to-teal-600", href: "/dashboard/payments" },
    { show: fin, label: t("d.stat_today"), value: money(st.today, locale, cur), I: CalendarCheck, c: "from-cyan-500 to-sky-600", href: "/dashboard/payments" },
    { show: fin, label: t("d.stat_remaining"), value: money(st.remaining, locale, cur), I: TrendingUp, c: "from-amber-500 to-orange-600", href: "/dashboard/finance" },
    { show: fin, label: t("d.stat_overdue"), value: money(st.overdue, locale, cur), I: AlertTriangle, c: "from-rose-500 to-red-600", href: "/dashboard/finance?overdue=1" },
    { show: fin || s.perms.has("payments.confirm"), label: t("d.stat_pending_orders"), value: `${st.pending_orders ?? 0} · ${money(st.pending_amount, locale, cur)}`, I: FileCheck2, c: "from-yellow-500 to-amber-600", href: "/dashboard/orders?status=pending" },
    { show: s.perms.has("applications.manage"), label: t("d.stat_new_apps"), value: st.new_apps ?? 0, I: Inbox, c: "from-pink-500 to-rose-600", href: "/dashboard/applications" },
  ].filter((c) => c.show);

  const byProgram = (st.by_program ?? []) as any[];
  const max = Math.max(1, ...byProgram.map((p) => Number(p.n)));

  return (
    <div className="space-y-6">
      {sp.denied && <div className="card p-4 border-rose-300 bg-rose-500/10 text-rose-600 font-bold">{t("c.not_allowed")}</div>}
      <PageHeader
        title={`${t("c.welcome")}، ${s.profile.full_name}`}
        subtitle={roleLabel(s, t, locale)}
        actions={
          s.perms.has("students.create") ? (
            <Link href="/dashboard/students/new" className="btn-primary"><UserPlus className="size-4" />{t("s.new")}</Link>
          ) : null
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map(({ label, value, I, c, href }) => (
          <Link key={label} href={href} className="card p-5 flex items-center gap-4 hover:-translate-y-0.5 hover:shadow-lg transition">
            <span className={`size-14 rounded-2xl bg-gradient-to-br ${c} text-white grid place-items-center shadow-lg shrink-0`}>
              <I className="size-7" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm text-muted font-semibold">{label}</span>
              <span className="block text-xl font-black truncate">{value}</span>
            </span>
          </Link>
        ))}
      </div>
      <div className="grid lg:grid-cols-5 gap-6">
        <div className="card p-5 lg:col-span-2">
          <h2 className="font-black mb-4">{t("d.by_program")}</h2>
          <div className="space-y-4">
            {byProgram.map((p, i) => (
              <div key={i}>
                <div className="flex justify-between text-sm font-semibold mb-1.5">
                  <span>{pick(p, "name", locale)}</span>
                  <span className="text-muted">{p.n}</span>
                </div>
                <div className="h-2.5 rounded-full bg-border/70 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-l from-primary to-secondary" style={{ width: `${(Number(p.n) / max) * 100}%` }} />
                </div>
              </div>
            ))}
            {byProgram.length === 0 && <p className="text-muted text-sm">{t("p.none")}</p>}
          </div>
        </div>
        <div className="card lg:col-span-3 overflow-hidden">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-black">{t("d.recent_activity")}</h2>
            {s.perms.has("students.view") && <Link href="/dashboard/students" className="text-sm font-bold text-primary">{t("c.view_all")}</Link>}
          </div>
          <ul>
            {(activity ?? []).map((a: any) => (
              <li key={a.id}>
                <Link href={`/dashboard/students/${a.id}`} className="flex items-center gap-3 px-5 py-3 border-t border-border hover:bg-primary/5">
                  <span className="size-9 rounded-full bg-primary/10 text-primary grid place-items-center font-black text-sm shrink-0">
                    {(a.full_name_ar || "?").trim().charAt(0)}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-sm truncate">{locale === "en" && a.full_name_en ? a.full_name_en : a.full_name_ar}</span>
                    <span className="block text-xs text-muted truncate">{a.code} · {a.last_activity ?? "—"}</span>
                  </span>
                  <span className="text-xs text-muted whitespace-nowrap">{fmtDate(a.last_activity_at, locale, true)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
