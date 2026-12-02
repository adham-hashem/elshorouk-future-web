import { redirect } from "next/navigation";
import { AuthCard, ResetForm } from "@/components/auth-forms";
import { getI18n } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ResetPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?error=link");
  const { t, locale, settings } = await getI18n();
  return (
    <AuthCard title={t("a.reset_title")} siteName={locale === "ar" ? settings.site.name_ar : settings.site.name_en} logo={settings.site.logo_url}>
      <ResetForm />
    </AuthCard>
  );
}
