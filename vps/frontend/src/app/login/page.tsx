import { redirect } from "next/navigation";
import { AuthCard, LoginForm } from "@/components/auth-forms";
import { getI18n } from "@/lib/i18n-server";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await getSession();
  if (s) redirect(s.profile.role === "student" ? "/portal" : "/dashboard");
  const { t, locale, settings } = await getI18n();
  return (
    <AuthCard title={t("a.login_title")} sub={t("a.login_sub")} siteName={locale === "ar" ? settings.site.name_ar : settings.site.name_en} logo={settings.site.logo_url}>
      <LoginForm next={sp.next} error={sp.error} />
    </AuthCard>
  );
}
