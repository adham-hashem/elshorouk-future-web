import { getI18n } from "@/lib/i18n-server";
import { getPublicPrograms } from "@/lib/public-data";
import { Section } from "@/components/sections";

export default async function Home() {
  const { locale, t, settings } = await getI18n();
  const programs = await getPublicPrograms();
  const sections = (settings.home.sections ?? []).filter((s) => s.enabled);
  return (
    <>
      {sections.map((s) => (
        <Section key={s.id} s={s} ctx={{ locale, t, programs, site: settings.site }} />
      ))}
    </>
  );
}
