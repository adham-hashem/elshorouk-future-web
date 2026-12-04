import { AuthCard, SetupForm } from "@/components/auth-forms";
import { getI18n } from "@/lib/i18n-server";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const { t, locale, settings } = await getI18n();
  const { hasAdmin } = await api<{ hasAdmin: boolean }>("/auth/setup");
  return (
    <AuthCard title={t("setup.title")} siteName={locale === "ar" ? settings.site.name_ar : settings.site.name_en} logo={settings.site.logo_url}>
      {hasAdmin ? <p className="card p-5 font-bold">{t("setup.exists")}</p> : <SetupForm />}
    </AuthCard>
  );
}
