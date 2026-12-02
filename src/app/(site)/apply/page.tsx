import { getI18n } from "@/lib/i18n-server";
import { getPublicPrograms } from "@/lib/public-data";
import { ApplyForm } from "./form";
import { pick } from "@/lib/utils";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("ap.form_title") };
}

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ program?: string }> }) {
  const { t, locale, settings } = await getI18n();
  const programs = await getPublicPrograms();
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-2xl px-4 pt-10">
      <div className="text-center mb-8">
        <h1 className="section-title gradient-text">{t("ap.form_title")}</h1>
        <p className="mt-3 text-muted">{t("ap.form_sub")}</p>
      </div>
      <div className="card p-6 md:p-8">
        {settings.site.allow_applications ? (
          <ApplyForm programs={programs.map((p) => ({ id: p.id, name: pick(p, "name", locale) }))} selected={sp.program} />
        ) : (
          <p className="text-center font-bold text-muted py-10">{t("ap.closed")}</p>
        )}
      </div>
    </div>
  );
}
