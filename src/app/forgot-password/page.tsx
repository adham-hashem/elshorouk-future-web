import { AuthCard, ForgotForm } from "@/components/auth-forms";
import { getI18n } from "@/lib/i18n-server";

export default async function ForgotPage() {
  const { t, locale, settings } = await getI18n();
  return (
    <AuthCard title={t("a.forgot_title")} sub={t("a.forgot_sub")} siteName={locale === "ar" ? settings.site.name_ar : settings.site.name_en} logo={settings.site.logo_url}>
      <ForgotForm />
    </AuthCard>
  );
}
