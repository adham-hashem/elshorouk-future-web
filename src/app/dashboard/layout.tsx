import { roleLabel } from "@/lib/roles";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { DashboardShell, type NavEntry } from "@/components/dashboard-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  const { t, locale, settings } = await getI18n();
  const db = admin();
  const has = (p: Parameters<typeof s.perms.has>[0]) => s.perms.has(p);

  const [orders, apps] = await Promise.all([
    has("payments.confirm") || has("finance.view")
      ? db.from("payment_orders").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
    has("applications.manage")
      ? db.from("applications").select("id", { count: "exact", head: true }).eq("status", "new")
      : Promise.resolve({ count: 0 }),
  ]);

  const G1 = t("d.section_main"), G2 = t("d.section_finance"), G3 = t("d.section_setup");
  const all: (NavEntry & { show: boolean })[] = [
    { href: "/dashboard", label: t("d.overview"), icon: "LayoutDashboard", group: G1, show: true },
    { href: "/dashboard/students", label: t("d.students"), icon: "Users", group: G1, show: has("students.view") },
    { href: "/dashboard/applications", label: t("d.applications"), icon: "Inbox", group: G1, show: has("applications.manage"), badge: apps.count ?? 0 },
    { href: "/dashboard/notifications", label: t("d.notifications"), icon: "Bell", group: G1, show: true },
    { href: "/dashboard/orders", label: t("d.orders"), icon: "FileCheck2", group: G2, show: has("finance.view") || has("payments.confirm") || has("orders.create"), badge: orders.count ?? 0 },
    { href: "/dashboard/finance", label: t("d.finance"), icon: "Wallet", group: G2, show: has("finance.view") },
    { href: "/dashboard/payments", label: t("d.payments"), icon: "Receipt", group: G2, show: has("finance.view") || has("payments.confirm") },
    { href: "/dashboard/programs", label: t("d.programs"), icon: "GraduationCap", group: G3, show: has("programs.manage") },
    { href: "/dashboard/years", label: t("d.years"), icon: "CalendarRange", group: G3, show: has("years.manage") },
    { href: "/dashboard/fields", label: t("d.fields"), icon: "ListPlus", group: G3, show: has("fields.manage") },
    { href: "/dashboard/users", label: t("d.users"), icon: "ShieldCheck", group: G3, show: has("users.manage") },
    { href: "/dashboard/settings", label: t("d.settings"), icon: "Settings", group: G3, show: has("settings.manage") },
    { href: "/dashboard/activity", label: t("d.activity"), icon: "History", group: G3, show: has("activity.view") },
  ];

  return (
    <DashboardShell
      nav={all.filter((n) => n.show).map(({ show, ...n }) => n)}
      user={{ name: s.profile.full_name || s.user.email || "", role: roleLabel(s, t, locale) }}
      siteName={locale === "ar" ? settings.site.name_ar : settings.site.name_en}
      logo={settings.site.logo_url}
    >
      {children}
    </DashboardShell>
  );
}
