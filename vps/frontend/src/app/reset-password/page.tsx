import { redirect } from "next/navigation";
import { AuthCard, ResetForm } from "@/components/auth-forms";
import { getI18n } from "@/lib/i18n-server";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; login?: string }> }) {
  const { token, login } = await searchParams;
  if (!token && !login) redirect("/forgot-password");
  if (token) {
    const { valid } = await api<{ valid: boolean }>(`/auth/reset/${encodeURIComponent(token)}`);
    if (!valid) redirect("/login?error=link");
  }
  const { t, locale, settings } = await getI18n();
  return (
    <AuthCard title={t("a.reset_title")} siteName={locale === "ar" ? settings.site.name_ar : settings.site.name_en} logo={settings.site.logo_url}>
      <ResetForm token={token} login={token ? undefined : login} />
    </AuthCard>
  );
}
