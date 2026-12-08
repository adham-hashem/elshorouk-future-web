import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { apiOrNull } from "@/lib/api";
import { pick } from "@/lib/utils";
import { PageHeader } from "@/components/dashboard-shell";
import { PriceCard } from "./price-card";
import { SubjectsCard } from "./subjects-card";

export default async function ProgramPricing({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("programs.manage");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const r = await apiOrNull<{ program: any; years: any[]; prices: any[] }>(`/data/programs/${encodeURIComponent(id)}`);
  if (!r) notFound();
  const subjects = (await apiOrNull<any[]>(`/data/programs/${encodeURIComponent(id)}/subjects`)) ?? [];
  const { program, years, prices } = r;
  return (
    <div>
      <PageHeader title={`${t("p.pricing")} — ${pick(program as any, "name", locale)}`} subtitle={t("p.pricing_hint")} actions={<Link href="/dashboard/programs" className="btn-outline">{t("c.back")}</Link>} />
      {!years.length && (
        <div className="card p-8 text-center">
          <p className="text-muted mb-4">{t("p.no_intakes")}</p>
          <Link href="/dashboard/years" className="btn-primary">{t("d.years")}</Link>
        </div>
      )}
      <div className="space-y-8">
        {((years ?? []) as any[]).map((y) => (
          <section key={y.id}>
            <h2 className="text-lg font-black mb-3 flex items-center gap-2">
              {y.name} {y.is_current && <span className="badge bg-accent/15 text-accent">{t("y.current")}</span>}
            </h2>
            <div className="grid lg:grid-cols-2 gap-4">
              {(y.intakes ?? []).sort((a: any, b: any) => a.seq - b.seq).map((i: any) => (
                <PriceCard
                  key={i.id}
                  programId={id}
                  intake={{ id: i.id, name: pick(i, "name", locale) }}
                  profileFee={Number(i.profile_fee ?? 0)}
                  price={((prices ?? []) as any[]).find((p) => p.intake_id === i.id) ?? null}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
      <SubjectsCard programId={id} subjects={subjects} />
    </div>
  );
}
