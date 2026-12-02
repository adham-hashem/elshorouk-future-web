import Link from "next/link";
import { KeyRound, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { cn, fmtDate } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { ActionButton } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { UserForm, PermissionsEditor } from "./forms";
import { deleteUser, sendUserReset } from "@/app/actions/setup";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const s = await requireStaff("users.manage");
  const { t, locale, settings } = await getI18n();
  const tab = (await searchParams).tab ?? "staff";
  let q = admin().from("profiles").select("*").order("created_at", { ascending: false });
  q = tab === "students" ? q.eq("role", "student") : q.neq("role", "student");
  const { data: users } = tab === "permissions" ? { data: [] } : await q;

  return (
    <div>
      <PageHeader title={t("d.users")} actions={tab === "staff" ? <UserForm /> : null} />
      <div className="flex gap-1 card p-1.5 mb-5 w-fit">
        {[["staff", t("u.staff")], ["students", t("u.students")], ["permissions", t("u.permissions")]].map(([k, l]) => (
          <Link key={k} href={`?tab=${k}`} className={cn("px-4 py-2 rounded-xl text-sm font-bold", tab === k ? "bg-primary text-white" : "hover:bg-primary/10")}>{l}</Link>
        ))}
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
                {((users ?? []) as any[]).map((u) => (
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
                      <div className="flex">
                        <UserForm user={u} />
                        {u.email && <ActionButton run={sendUserReset.bind(null, u.email)} title={t("u.send_reset")} className="btn-ghost btn-sm"><KeyRound className="size-4" /></ActionButton>}
                        {u.id !== s.user.id && <ActionButton run={deleteUser.bind(null, u.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600"><Trash2 className="size-4" /></ActionButton>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!users?.length && <p className="py-14 text-center text-muted">{t("c.no_results")}</p>}
        </div>
      )}
    </div>
  );
}
