import Link from "next/link";
import { Trash2, UserPlus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { cn, fmtDate, pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { ActionButton } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { setApplicationStatus, deleteApplication } from "@/app/actions/setup";

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const s = await requireStaff("applications.manage");
  const { t, locale } = await getI18n();
  const status = (await searchParams).status ?? "new";
  let q = admin().from("applications").select("*, programs(name_ar,name_en)").order("created_at", { ascending: false }).limit(300);
  if (status !== "all") q = q.eq("status", status);
  const { data } = await q;
  return (
    <div>
      <PageHeader title={t("ap.title")} />
      <div className="flex gap-1 card p-1.5 mb-5 w-fit max-w-full overflow-x-auto">
        {["new", "contacted", "converted", "rejected", "all"].map((x) => (
          <Link key={x} href={`?status=${x}`} className={cn("px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap", status === x ? "bg-primary text-white" : "hover:bg-primary/10")}>
            {x === "all" ? t("c.all") : t(`ap.st_${x}`)}
          </Link>
        ))}
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {((data ?? []) as any[]).map((a) => (
          <div key={a.id} className="card p-5 flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-black text-lg">{a.full_name}</p>
                <p className="text-xs text-muted">{fmtDate(a.created_at, locale, true)}</p>
              </div>
              <StatusBadge status={a.status} label={t(`ap.st_${a.status}`)} />
            </div>
            <ul className="mt-3 space-y-1 text-sm flex-1">
              <li>📞 <a href={`tel:${a.phone}`} dir="ltr" className="font-bold">{a.phone}</a></li>
              {a.email && <li>✉️ {a.email}</li>}
              {a.national_id && <li className="font-mono">🪪 {a.national_id}</li>}
              {a.programs && <li>🎓 <b>{pick(a.programs, "name", locale)}</b></li>}
              {a.message && <li className="text-muted mt-2 whitespace-pre-line">{a.message}</li>}
            </ul>
            <div className="flex flex-wrap gap-2 mt-4">
              {a.status !== "converted" && s.perms.has("students.create") && (
                <Link href={`/dashboard/students/new?app=${a.id}`} className="btn-primary btn-sm"><UserPlus className="size-4" />{t("ap.convert")}</Link>
              )}
              {a.student_id && <Link href={`/dashboard/students/${a.student_id}`} className="btn-outline btn-sm">{t("s.profile")}</Link>}
              {a.status === "new" && <ActionButton run={setApplicationStatus.bind(null, a.id, "contacted")}>{t("ap.st_contacted")}</ActionButton>}
              {a.status !== "rejected" && a.status !== "converted" && <ActionButton run={setApplicationStatus.bind(null, a.id, "rejected")} className="btn-ghost btn-sm">{t("ap.st_rejected")}</ActionButton>}
              <ActionButton run={deleteApplication.bind(null, a.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600 ms-auto"><Trash2 className="size-4" /></ActionButton>
            </div>
          </div>
        ))}
      </div>
      {!data?.length && <p className="card py-14 text-center text-muted">{t("ap.none")}</p>}
    </div>
  );
}
