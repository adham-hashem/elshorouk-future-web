import Link from "next/link";
import { CheckCheck, Mail, MailOpen } from "lucide-react";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { cn, fmtDate, pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { ActionButton } from "@/components/ui";
import { markRead } from "@/app/actions/notifications";

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const s = await getSession();
  if (!s) redirect("/login");
  const { t, locale } = await getI18n();
  const f = (await searchParams).f ?? "all";
  let q = admin().from("notifications").select("*").eq("user_id", s.user.id).order("created_at", { ascending: false }).limit(200);
  if (f === "unread") q = q.is("read_at", null);
  if (f === "read") q = q.not("read_at", "is", null);
  const { data } = await q;
  const run = async (id: string, unread: boolean) => {
    "use server";
    return markRead(id, unread);
  };
  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t("d.notifications")}
        actions={<ActionButton run={async () => { "use server"; return markRead("all"); }} className="btn-outline"><CheckCheck className="size-4" />{t("d.mark_all_read")}</ActionButton>}
      />
      <div className="flex gap-1 card p-1.5 mb-4 w-fit">
        {[["all", t("c.all")], ["unread", t("d.unread")], ["read", t("d.read")]].map(([k, l]) => (
          <Link key={k} href={`?f=${k}`} className={cn("px-4 py-2 rounded-xl text-sm font-bold", f === k ? "bg-primary text-white" : "hover:bg-primary/10")}>{l}</Link>
        ))}
      </div>
      <div className="card divide-y divide-border">
        {((data ?? []) as any[]).map((n) => (
          <div key={n.id} className={cn("flex items-start gap-3 p-4", !n.read_at && "bg-primary/[0.05]")}>
            <span className={cn("mt-1 size-2.5 rounded-full shrink-0", n.read_at ? "bg-border" : "bg-primary")} />
            <div className="flex-1 min-w-0">
              {n.link ? <Link href={n.link} className="font-bold hover:text-primary">{pick(n, "title", locale)}</Link> : <p className="font-bold">{pick(n, "title", locale)}</p>}
              {pick(n, "body", locale) && <p className="text-sm text-muted">{pick(n, "body", locale)}</p>}
              <p className="text-xs text-muted mt-1">{fmtDate(n.created_at, locale, true)}</p>
            </div>
            <ActionButton run={run.bind(null, n.id, !!n.read_at)} className="btn-ghost btn-sm" title={n.read_at ? t("d.unread") : t("d.read")}>
              {n.read_at ? <Mail className="size-4" /> : <MailOpen className="size-4" />}
            </ActionButton>
          </div>
        ))}
        {!data?.length && <p className="py-14 text-center text-muted">{t("d.no_notifications")}</p>}
      </div>
    </div>
  );
}
