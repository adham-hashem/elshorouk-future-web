"use client";
import { useState } from "react";
import { Pencil, Plus, ShieldCheck } from "lucide-react";
import { ActionForm, Field, Modal, SubmitButton, Toggle } from "@/components/ui";
import { useI18n, useToast } from "@/components/providers";
import { createUser, updateUser } from "@/app/actions/setup";
import { saveSettings } from "@/app/actions/settings";
import { PERMISSIONS, type PermissionMatrix } from "@/lib/permissions";
import { useRouter } from "next/navigation";

const STAFF = ["admin", "student_affairs", "accountant"];

export function UserForm({ user, isAdmin = false }: { user?: any; isAdmin?: boolean }) {
  const { t } = useI18n();
  const roles = isAdmin ? STAFF : STAFF.filter((r) => r !== "admin");
  return (
    <Modal
      title={user ? user.full_name : t("u.new")}
      trigger={(o) => user ? <button className="btn-ghost btn-sm" onClick={o}><Pencil className="size-4" /></button> : <button className="btn-primary" onClick={o}><Plus className="size-4" />{t("u.new")}</button>}
    >
      {(close) => (
        <ActionForm action={user ? updateUser : createUser} onSuccess={close} className="grid sm:grid-cols-2 gap-4">
          {user && <input type="hidden" name="id" value={user.id} />}
          <Field label={t("u.full_name")}><input name="full_name" defaultValue={user?.full_name} required className="input" /></Field>
          <Field label={t("c.phone")}><input name="phone" defaultValue={user?.phone ?? ""} className="input" dir="ltr" /></Field>
          {!user && <Field label={t("c.email")}><input name="email" type="email" required className="input" dir="ltr" /></Field>}
          {user?.role !== "student" && (
            <Field label={t("u.role")}>
              <select name="role" defaultValue={user?.role ?? "student_affairs"} className="input">
                {roles.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
              </select>
            </Field>
          )}
          {!user && (
            <Field label={t("c.password")} hint={t("u.password_hint")} className="sm:col-span-2">
              <input name="password" type="text" minLength={8} className="input" dir="ltr" autoComplete="new-password" />
            </Field>
          )}
          {user && <div className="sm:col-span-2"><Toggle name="active" defaultChecked={user.active} label={t("c.active")} /></div>}
          <SubmitButton className="sm:col-span-2">{t("c.save")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}

export function PermissionsEditor({ matrix }: { matrix: PermissionMatrix }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [m, setM] = useState<PermissionMatrix>(matrix);
  const [busy, setBusy] = useState(false);
  const roles = ["student_affairs", "accountant"] as const;
  const toggle = (r: (typeof roles)[number], p: string) =>
    setM({ ...m, [r]: m[r].includes(p as never) ? m[r].filter((x) => x !== p) : [...m[r], p as never] });
  return (
    <div className="card overflow-hidden">
      <div className="p-4 border-b border-border">
        <h2 className="font-black flex items-center gap-2"><ShieldCheck className="size-5 text-primary" />{t("u.permissions")}</h2>
        <p className="text-sm text-muted mt-1">{t("u.permissions_hint")}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th />
              <th className="text-center">{t("role.admin")}</th>
              {roles.map((r) => <th key={r} className="text-center">{t(`role.${r}`)}</th>)}
            </tr>
          </thead>
          <tbody>
            {PERMISSIONS.map((p) => (
              <tr key={p}>
                <td className="font-semibold">{t(`perm.${p}`)}</td>
                <td className="text-center"><input type="checkbox" checked disabled className="size-4" /></td>
                {roles.map((r) => (
                  <td key={r} className="text-center">
                    <input type="checkbox" className="size-4 cursor-pointer" checked={m[r].includes(p)} onChange={() => toggle(r, p)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="p-4">
        <button
          className="btn-primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await saveSettings("permissions", JSON.stringify(m));
            setBusy(false);
            if (r.ok) { toast(r.message ?? "✓"); router.refresh(); } else toast(r.error, "err");
          }}
        >
          {t("c.save")}
        </button>
      </div>
    </div>
  );
}
