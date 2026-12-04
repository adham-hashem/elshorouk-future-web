import { getI18n } from "@/lib/i18n-server";
import { getPublicPrograms } from "@/lib/public-data";
import { ProgramCard } from "@/components/sections";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("w.programs") };
}

export default async function ProgramsPage() {
  const { locale, t } = await getI18n();
  const programs = await getPublicPrograms();
  return (
    <div className="mx-auto max-w-7xl px-4 pt-10">
      <div className="text-center mb-12">
        <h1 className="section-title gradient-text">{t("p.title")}</h1>
        <div className="mt-4 h-1.5 w-16 mx-auto rounded-full bg-gradient-to-l from-primary to-secondary" />
      </div>
      {programs.length === 0 ? (
        <p className="text-center text-muted">{t("p.none")}</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {programs.map((p) => <ProgramCard key={p.id} p={p} locale={locale} t={t} />)}
        </div>
      )}
    </div>
  );
}
