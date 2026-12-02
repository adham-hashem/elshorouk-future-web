import Link from "next/link";
import { KeyRound, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { cn, fmtDate } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { ActionButton } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { Pagination } from "@/components/pagination";
import { UserForm, PermissionsEditor } from "./forms";
import { deleteUser, sendUserReset } from "@/app/actions/setup";

const SIZE = 30;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; page?: string }> }) {
  const s = await requireStaff("users.manage");
  const { t, locale, settings } = await getI18n();
  const sp = await searchParams;
  const isAdmin = s.profile.role === "admin";
  // Only admins may edit the permission matrix.
  const tab = sp.tab === "students" ? "students" : sp.tab === "permissions" && isAdmin ? "permissions" : "staff";
  const page = Math.max(1, Number(sp.page) || 1);

  let users: any[] = [];
  let count = 0;
  if (tab !== "permissions") {
    let q = admin().from("profiles").select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
    q = tab === "students" ? q.eq("role", "student") : q.neq("role", "student");
    const term = sp.q?.trim().replace(/[%,()\\_]/g, "");
    if (term) q = q.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`);
    const r = await q;
    users = (r.data ?? []) as any[];
    count = r.count ?? 0;
  }
  const tabs: [string, string][] = [["staff", t("u.staff")], ["students", t("u.students")], ...(isAdmin ? [["permissions", t("u.permissions")] as [string, string]] : [])];

  return (
    <div>
      <PageHeader title={t("d.users")} actions={tab === "staff" ? <UserForm isAdmin={isAdmin} /> : null} />
      <div className="flex flex-wrap gap-3 items-center mb-5">
        <div className="flex gap-1 card p-1.5 w-fit">
          {tabs.map(([k, l]) => (
            <Link key={k} href={`?tab=${k}`} className={cn("px-4 py-2 rounded-xl text-sm font-bold", tab === k ? "bg-primary text-white" : "hover:bg-primary/10")}>{l}</Link>
          ))}
        </div>
        {tab !== "permissions" && (
          <form className="flex gap-2 flex-1 min-w-60 max-w-md">
            <input type="hidden" name="tab" value={tab} />
            <input name="q" defaultValue={sp.q} placeholder={t("c.search")} className="input" />
            <button className="btn-primary">{t("c.search")}</button>
          </form>
        )}
      </div>
      {tab === "permissions" ? (
        <PermissionsEditor matrix={settings.permissions} />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>{t("u.full_name")}</th><th>{t("c.email")}</th><th>{t("c.phone")}</th><th>{t("u.role")}</th><th>{t("c.status")}</th><th>{t("c.created_at")}</th><th /></tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const locked = u.role === "admin" && !isAdmin; // non-admins can't touch admins
                  return (
                    <tr key={u.id}>
                      <td className="font-bold">
                        {u.student_id ? <Link href={`/dashboard/students/${u.student_id}`} className="hover:text-primary">{u.full_name}</Link> : u.full_name}
                        {u.id === s.user.id && <span className="text-xs text-muted"> (you)</span>}
                      </td>
                      <td dir="ltr" className="text-start text-xs">{u.email}</td>
                      <td dir="ltr" className="text-start">{u.phone ?? "—"}</td>
                      <td><StatusBadge status={u.role} label={t(`role.${u.role}`)} /></td>
                      <td><StatusBadge status={u.active ? "active" : "cancelled"} label={u.active ? t("c.active") : t("c.inactive")} /></td>
                      <td className="text-xs">{fmtDate(u.created_at, locale)}</td>
                      <td className="whitespace-nowrap">
                        {!locked && (
                          <div className="flex">
                            <UserForm user={u} isAdmin={isAdmin} />
                            {u.email && <ActionButton run={sendUserReset.bind(null, u.email)} title={t("u.send_reset")} className="btn-ghost btn-sm"><KeyRound className="size-4" /></ActionButton>}
                            {u.id !== s.user.id && <ActionButton run={deleteUser.bind(null, u.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600"><Trash2 className="size-4" /></ActionButton>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!users.length && <p className="py-14 text-center text-muted">{t("c.no_results")}</p>}
          <Pagination page={page} total={count} size={SIZE} params={{ tab, q: sp.q }} t={t} />
        </div>
      )}
    </div>
  );
}
