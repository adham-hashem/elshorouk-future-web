import Link from "next/link";
import { redirect } from "next/navigation";
import { Pagination } from "@/components/pagination";
import { Ban, Receipt } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { cn, fmtDate, money } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { StatusBadge } from "@/components/badges";
import { ActionButton } from "@/components/ui";
import { ConfirmOrderButton } from "@/components/finance-forms";
import { cancelOrder } from "@/app/actions/finance";

const SIZE = 30;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string }> }) {
  const s = await requireStaff();
  if (!(s.perms.has("finance.view") || s.perms.has("payments.confirm") || s.perms.has("orders.create"))) redirect("/dashboard");
  const { t, locale, settings } = await getI18n();
  const sp = await searchParams;
  const status = sp.status ?? "pending";
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const db = admin();
  const page = Math.max(1, Number(sp.page) || 1);

  let q = db.from("payment_orders").select("*, students!inner(id,full_name_ar,full_name_en,code,phone)", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
  if (status !== "all") q = q.eq("status", status);
  if (sp.q) {
    const term = sp.q.trim().replace(/[%,()\_]/g, "");
    if (/^\d+$/.test(term)) q = q.eq("number", Number(term));
    else q = q.or(`full_name_ar.ilike.%${term}%,code.ilike.%${term}%`, { referencedTable: "students" });
  }
  const { data: orders, count } = await q;
  const ids = new Set<string>();
  for (const o of (orders ?? []) as any[]) [o.created_by, o.confirmed_by].forEach((x) => x && ids.add(x));
  const { data: people } = ids.size ? await db.from("profiles").select("id,full_name").in("id", [...ids]) : { data: [] };
  const who = (id?: string) => ((people ?? []) as any[]).find((p) => p.id === id)?.full_name ?? "—";
  const total = ((orders ?? []) as any[]).reduce((a, o) => a + Number(o.amount), 0);

  return (
    <div>
      <PageHeader title={t("d.orders")} subtitle={`${count ?? 0} · ${t("c.page")}: ${money(total, locale, cur)}`} />
      <div className="flex flex-wrap gap-3 items-center mb-5 no-print">
        <div className="flex gap-1 card p-1.5">
          {["pending", "paid", "cancelled", "all"].map((x) => (
            <Link key={x} href={`?status=${x}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`} className={cn("px-4 py-2 rounded-xl text-sm font-bold", status === x ? "bg-primary text-white" : "hover:bg-primary/10")}>
              {x === "all" ? t("c.all") : t(`f.o_${x}`)}
            </Link>
          ))}
        </div>
        <form className="flex gap-2 flex-1 min-w-60">
          <input type="hidden" name="status" value={status} />
          <input name="q" defaultValue={sp.q} placeholder={`${t("c.search")} (${t("c.name")} / ${t("s.code")} / ${t("f.order_no")})`} className="input" />
          <button className="btn-primary">{t("c.search")}</button>
        </form>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr><th>{t("f.order_no")}</th><th>{t("f.student")}</th><th>{t("c.amount")}</th><th>{t("c.date")}</th><th>{t("f.issued_by")}</th><th>{t("c.notes")}</th><th>{t("c.status")}</th><th /></tr>
            </thead>
            <tbody>
              {((orders ?? []) as any[]).map((o) => {
                const name = locale === "en" && o.students.full_name_en ? o.students.full_name_en : o.students.full_name_ar;
                return (
                  <tr key={o.id}>
                    <td className="font-mono font-black">#{o.number}</td>
                    <td>
                      <Link href={`/dashboard/students/${o.students.id}?tab=finance`} className="font-bold hover:text-primary">{name}</Link>
                      <div className="text-xs text-muted">{o.students.code} · <span dir="ltr">{o.students.phone}</span></div>
                    </td>
                    <td className="font-black">{money(o.amount, locale, cur)}</td>
                    <td className="text-xs whitespace-nowrap">{fmtDate(o.created_at, locale, true)}</td>
                    <td className="text-xs">{who(o.created_by)}{o.confirmed_by && <div className="text-muted">{t("f.confirmed_by")}: {who(o.confirmed_by)}</div>}</td>
                    <td className="text-xs max-w-48">{o.notes ?? o.cancel_reason ?? ""}</td>
                    <td><StatusBadge status={o.status} label={t(`f.o_${o.status}`)} /></td>
                    <td className="whitespace-nowrap">
                      <div className="flex gap-1">
                        {o.status === "pending" && s.perms.has("payments.confirm") && <ConfirmOrderButton order={{ id: o.id, number: o.number, amount: Number(o.amount), student: name }} />}
                        {o.status === "pending" && s.perms.has("orders.cancel") && (
                          <ActionButton run={cancelOrder.bind(null, o.id)} prompt={t("f.void_reason")} className="btn-ghost btn-sm text-rose-600" title={t("f.cancel_order")}><Ban className="size-4" /></ActionButton>
                        )}
                        {o.payment_id && <Link href={`/dashboard/payments/${o.payment_id}`} className="btn-ghost btn-sm"><Receipt className="size-4" /></Link>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!orders?.length && <p className="py-14 text-center text-muted">{t("f.no_orders")}</p>}
        <Pagination page={page} total={count ?? 0} size={SIZE} params={{ status, q: sp.q }} t={t} />
      </div>
    </div>
  );
}
