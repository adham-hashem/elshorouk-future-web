import Link from "next/link";
import { KeyRound, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { api } from "@/lib/api";
import { cn, fmtDate, pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { ActionButton } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { Pagination } from "@/components/pagination";
import { UserForm, PermissionsEditor, RoleForm } from "./forms";
import { deleteUser, sendUserReset, setUserPassword, deleteRole } from "@/app/actions/setup";

const SIZE = 30;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; page?: string }> }) {
  const s = await requireStaff("users.manage");
  const { t, locale, settings } = await getI18n();
  const sp = await searchParams;
  const isAdmin = s.profile.role === "admin";
  // Only admins may edit the permission matrix.
  const tab = sp.tab === "students" ? "students" : (sp.tab === "permissions" || sp.tab === "roles") && isAdmin ? sp.tab : "staff";
  const page = Math.max(1, Number(sp.page) || 1);

  const r = await api<{ crs: any[]; users: any[]; count: number; roleCounts: { role_id: string; n: number }[] }>("/data/users", { tab, q: sp.q, page });
  const allRoles = r.crs;
  // Non-admins may only assign custom roles whose permissions they already hold.
  const assignable = isAdmin ? allRoles : allRoles.filter((x) => (x.permissions as string[]).every((p) => s.perms.has(p as never)));
  const roleName = new Map(allRoles.map((x) => [x.id, pick(x, "name", locale)]));
  const users = r.users;
  const count = Number(r.count);
  const roleCounts = new Map<string, number>(r.roleCounts.map((x) => [x.role_id, Number(x.n)]));
  const tabs: [string, string][] = [["staff", t("u.staff")], ["students", t("u.students")], ...(isAdmin ? [["permissions", t("u.permissions")] as [string, string], ["roles", t("u.roles")] as [string, string]] : [])];

  return (
    <div>
      <PageHeader title={t("d.users")} actions={tab === "staff" ? <UserForm isAdmin={isAdmin} customRoles={assignable} /> : tab === "roles" ? <RoleForm /> : null} />
      <div className="flex flex-wrap gap-3 items-center mb-5">
        <div className="flex gap-1 card p-1.5 w-fit">
          {tabs.map(([k, l]) => (
            <Link key={k} href={`?tab=${k}`} className={cn("px-4 py-2 rounded-xl text-sm font-bold", tab === k ? "bg-primary text-white" : "hover:bg-primary/10")}>{l}</Link>
          ))}
        </div>
        {tab !== "permissions" && tab !== "roles" && (
          <form className="flex gap-2 flex-1 min-w-60 max-w-md">
            <input type="hidden" name="tab" value={tab} />
            <input name="q" defaultValue={sp.q} placeholder={t("c.search")} className="input" />
            <button className="btn-primary">{t("c.search")}</button>
          </form>
        )}
      </div>
      {tab === "permissions" ? (
        <PermissionsEditor matrix={settings.permissions} />
      ) : tab === "roles" ? (
        <div className="card overflow-hidden">
          <p className="p-4 text-sm text-muted border-b border-border">{t("u.roles_hint")}</p>
          <table className="table">
            <thead><tr><th>{t("c.name")}</th><th>{t("u.role_perms")}</th><th>{t("u.staff")}</th><th /></tr></thead>
            <tbody>
              {allRoles.map((r) => (
                <tr key={r.id}>
                  <td className="font-bold">{pick(r, "name", locale)}</td>
                  <td className="text-xs max-w-md">{(r.permissions as string[]).map((p) => t(`perm.${p}`)).join("، ") || "—"}</td>
                  <td>{roleCounts.get(r.id) ?? 0} {t("u.users_count")}</td>
                  <td className="whitespace-nowrap">
                    <div className="flex">
                      <RoleForm role={r} />
                      <ActionButton run={deleteRole.bind(null, r.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600"><Trash2 className="size-4" /></ActionButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!allRoles.length && <p className="py-14 text-center text-muted">{t("c.no_results")}</p>}
        </div>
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
                      <td><StatusBadge status={u.role} label={u.role === "custom" ? roleName.get(u.role_id) ?? "—" : t(`role.${u.role}`)} /></td>
                      <td><StatusBadge status={u.active ? "active" : "cancelled"} label={u.active ? t("c.active") : t("c.inactive")} /></td>
                      <td className="text-xs">{fmtDate(u.created_at, locale)}</td>
                      <td className="whitespace-nowrap">
                        {!locked && (
                          <div className="flex">
                            <UserForm user={u} isAdmin={isAdmin} customRoles={assignable} />
                            {u.email && <ActionButton run={sendUserReset.bind(null, u.email)} title={t("u.send_reset")} className="btn-ghost btn-sm"><KeyRound className="size-4" /></ActionButton>}
                            <ActionButton run={setUserPassword.bind(null, u.id)} prompt={t("u.set_password_prompt")} title={t("u.set_password")} className="btn-ghost btn-sm"><KeyRound className="size-4 text-amber-600" /></ActionButton>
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
