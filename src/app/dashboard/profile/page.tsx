import { roleLabel } from "@/lib/roles";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { PageHeader } from "@/components/dashboard-shell";
import { ChangePasswordForm } from "@/components/change-password";

export default async function ProfilePage() {
  const s = await requireStaff();
  const { t, locale } = await getI18n();
  return (
    <div className="max-w-xl space-y-5">
      <PageHeader title={t("d.profile")} />
      <div className="card p-5 space-y-2 text-sm">
        <h2 className="font-black mb-2">{t("pr.info")}</h2>
        <p><span className="text-muted">{t("u.full_name")}:</span> <b>{s.profile.full_name}</b></p>
        <p><span className="text-muted">{t("c.email")}:</span> <b dir="ltr">{s.user.email}</b></p>
        <p><span className="text-muted">{t("u.role")}:</span> <b>{roleLabel(s, t, locale)}</b></p>
      </div>
      <ChangePasswordForm />
    </div>
  );
}
