import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { LangToggle, NotificationBell, ThemeToggle } from "@/components/header-controls";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.profile.role !== "student") redirect("/dashboard");
  const { t, locale, settings } = await getI18n();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 bg-surface/85 backdrop-blur border-b border-border">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-2">
          <Link href="/" className="font-black flex items-center gap-2">
            {settings.site.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.site.logo_url} alt="" className="h-10" />
            ) : (
              <span className="size-9 rounded-xl bg-gradient-to-br from-primary to-secondary grid place-items-center text-white">☀</span>
            )}
            <span className="hidden sm:block">{t("po.title")}</span>
          </Link>
          <div className="flex-1" />
          <LangToggle />
          <ThemeToggle />
          <NotificationBell allHref="/portal#notifications" />
          <form action="/auth/signout" method="post">
            <button className="btn-ghost btn-sm text-rose-600" title={t("c.logout")}><LogOut className="size-4" /></button>
          </form>
        </div>
      </header>
      <main className="max-w-6xl mx-auto p-4 sm:p-6">{children}</main>
      <p className="text-center text-xs text-muted pb-6">{locale === "ar" ? settings.site.name_ar : settings.site.name_en}</p>
    </div>
  );
}
