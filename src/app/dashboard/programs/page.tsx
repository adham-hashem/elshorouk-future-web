import Link from "next/link";
import { Settings2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { DynIcon, ActionButton } from "@/components/ui";
import { StatusBadge } from "@/components/badges";
import { ProgramFormButton } from "./program-form";
import { deleteProgram } from "@/app/actions/setup";

export default async function ProgramsAdmin() {
  await requireStaff("programs.manage");
  const { t, locale } = await getI18n();
  const db = admin();
  const [{ data: programs }, { data: en }] = await Promise.all([
    db.from("programs").select("*").order("sort_order").order("created_at"),
    db.from("enrollments").select("program_id").neq("status", "cancelled"),
  ]);
  const counts = new Map<string, number>();
  for (const e of (en ?? []) as any[]) counts.set(e.program_id, (counts.get(e.program_id) ?? 0) + 1);

  return (
    <div>
      <PageHeader title={t("p.title")} actions={<ProgramFormButton />} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {((programs ?? []) as any[]).map((p) => (
          <div key={p.id} className="card overflow-hidden flex flex-col">
            <div className="h-28 bg-gradient-to-br from-primary to-indigo-900 relative">
              {p.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image_url} alt="" className="size-full object-cover" />
              ) : (
                <DynIcon name={p.icon} className="absolute inset-0 m-auto size-12 text-white/90" />
              )}
            </div>
            <div className="p-4 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-black text-lg">{pick(p, "name", locale)}</h3>
                <div className="flex gap-1">
                  {!p.active && <StatusBadge status="cancelled" label={t("c.inactive")} />}
                  {!p.show_on_site && <StatusBadge status="pending" label="🔒" />}
                </div>
              </div>
              <p className="text-sm text-muted mt-1 line-clamp-2">{pick(p, "short", locale)}</p>
              <p className="text-sm mt-3"><b>{counts.get(p.id) ?? 0}</b> {t("p.enrolled_count")}</p>
            </div>
            <div className="flex gap-2 p-4 pt-0">
              <Link href={`/dashboard/programs/${p.id}`} className="btn-primary btn-sm flex-1"><Settings2 className="size-4" />{t("p.pricing")}</Link>
              <ProgramFormButton program={p} />
              <ActionButton run={deleteProgram.bind(null, p.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600">{t("c.delete")}</ActionButton>
            </div>
          </div>
        ))}
      </div>
      {!programs?.length && <p className="card py-14 text-center text-muted">{t("p.none")}</p>}
    </div>
  );
}
