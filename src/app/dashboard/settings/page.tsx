import Link from "next/link";
import { ExternalLink, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { cn, pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { ActionButton } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { GeneralEditor, ThemeEditor, HomeEditor, NavEditor, TextsEditor, FinanceEditor } from "./editors";
import { PageForm } from "./page-form";
import { deletePage } from "@/app/actions/settings";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireStaff("settings.manage");
  const { t, locale, settings } = await getI18n();
  const tab = (await searchParams).tab ?? "general";
  const tabs = ["general", "theme", "home", "nav", "pages", "texts", "finance"];
  const pages = tab === "pages" ? ((await admin().from("pages").select("*").order("sort_order")).data ?? []) : [];

  return (
    <div className="max-w-5xl">
      <PageHeader title={t("d.settings")} actions={<Link href="/" target="_blank" className="btn-outline"><ExternalLink className="size-4" />{t("d.view_site")}</Link>} />
      <div className="flex gap-1 card p-1.5 mb-5 overflow-x-auto">
        {tabs.map((k) => (
          <Link key={k} href={`?tab=${k}`} className={cn("px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap", tab === k ? "bg-primary text-white" : "hover:bg-primary/10")}>{t(`set.${k}`)}</Link>
        ))}
      </div>
      {tab === "general" && <GeneralEditor initial={settings.site} />}
      {tab === "theme" && <ThemeEditor initial={settings.theme} />}
      {tab === "home" && <HomeEditor initial={settings.home.sections} />}
      {tab === "nav" && <NavEditor initial={settings.nav.items} />}
      {tab === "texts" && <TextsEditor initial={settings.translations} />}
      {tab === "finance" && <FinanceEditor initial={settings.finance} />}
      {tab === "pages" && (
        <div className="card overflow-hidden">
          <div className="p-4 flex justify-end"><PageForm /></div>
          <table className="table">
            <thead><tr><th>{t("c.title")}</th><th>{t("c.link")}</th><th>{t("c.status")}</th><th /></tr></thead>
            <tbody>
              {(pages as any[]).map((p) => (
                <tr key={p.id}>
                  <td className="font-bold">{pick(p, "title", locale)}</td>
                  <td><Link href={`/p/${p.slug}`} target="_blank" className="text-primary font-mono text-xs" dir="ltr">/p/{p.slug}</Link></td>
                  <td className="space-x-1 rtl:space-x-reverse">
                    <StatusBadge status={p.published ? "active" : "cancelled"} label={p.published ? t("set.published") : t("c.inactive")} />
                    {p.show_in_nav && <StatusBadge status="new" label={t("set.show_in_nav")} />}
                  </td>
                  <td className="whitespace-nowrap">
                    <PageForm page={p} />
                    <ActionButton run={deletePage.bind(null, p.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600"><Trash2 className="size-4" /></ActionButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!pages.length && <p className="py-10 text-center text-muted">{t("c.no_results")}</p>}
        </div>
      )}
    </div>
  );
}
