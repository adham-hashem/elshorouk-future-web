import { AuthCard, SetupForm } from "@/components/auth-forms";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const { t, locale, settings } = await getI18n();
  const { count } = await admin().from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
  return (
    <AuthCard title={t("setup.title")} siteName={locale === "ar" ? settings.site.name_ar : settings.site.name_en} logo={settings.site.logo_url}>
      {(count ?? 0) > 0 ? <p className="card p-5 font-bold">{t("setup.exists")}</p> : <SetupForm />}
    </AuthCard>
  );
}
