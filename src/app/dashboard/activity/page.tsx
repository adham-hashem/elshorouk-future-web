import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireStaff("activity.view");
  const { t, locale } = await getI18n();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const size = 50;
  const { data, count } = await admin()
    .from("activity_log")
    .select("*, students(id,full_name_ar,code)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * size, page * size - 1);
  const pages = Math.ceil((count ?? 0) / size);
  return (
    <div>
      <PageHeader title={t("d.activity")} subtitle={`${count ?? 0}`} />
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>{t("c.date")}</th><th>{t("u.full_name")}</th><th>{t("c.actions")}</th><th>{t("f.student")}</th></tr></thead>
            <tbody>
              {((data ?? []) as any[]).map((a) => (
                <tr key={a.id}>
                  <td className="text-xs whitespace-nowrap">{fmtDate(a.created_at, locale, true)}</td>
                  <td className="font-semibold">{a.actor_name ?? "—"}</td>
                  <td>
                    <span className="font-bold">{a.details?.summary ?? a.action}</span>
                    <span className="block text-[11px] text-muted font-mono" dir="ltr">{a.action}</span>
                  </td>
                  <td>{a.students ? <Link href={`/dashboard/students/${a.students.id}`} className="hover:text-primary font-semibold">{a.students.full_name_ar} <span className="text-muted text-xs">{a.students.code}</span></Link> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex justify-between items-center p-4 border-t border-border text-sm">
            <span className="text-muted">{t("c.page")} {page} {t("c.of")} {pages}</span>
            <div className="flex gap-2">
              {page > 1 && <Link className="btn-outline btn-sm" href={`?page=${page - 1}`}>{t("c.prev")}</Link>}
              {page < pages && <Link className="btn-outline btn-sm" href={`?page=${page + 1}`}>{t("c.next")}</Link>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
