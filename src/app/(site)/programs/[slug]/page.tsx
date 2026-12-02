import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock } from "lucide-react";
import { getI18n } from "@/lib/i18n-server";
import { getPublicPrograms } from "@/lib/public-data";
import { RichText } from "@/components/sections";
import { DynIcon } from "@/components/ui";
import { pick } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

async function find(slug: string) {
  const list = await getPublicPrograms();
  return list.find((p) => p.slug === decodeURIComponent(slug));
}

export async function generateMetadata({ params }: Props) {
  const { locale } = await getI18n();
  const p = await find((await params).slug);
  return { title: p ? pick(p, "name", locale) : "" };
}

export default async function ProgramPage({ params }: Props) {
  const { locale, t } = await getI18n();
  const p = await find((await params).slug);
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-5xl px-4 pt-8">
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-primary to-indigo-900 text-white p-8 md:p-12">
        {p.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image_url} alt="" className="absolute inset-0 size-full object-cover opacity-25" />
        )}
        <div className="absolute -top-16 -end-16 size-64 rounded-full bg-secondary/40 blur-3xl" />
        <div className="relative flex flex-col md:flex-row gap-6 md:items-center">
          <span className="size-20 rounded-2xl bg-white/15 grid place-items-center shrink-0">
            <DynIcon name={p.icon} className="size-10 text-secondary" />
          </span>
          <div>
            <h1 className="text-3xl md:text-5xl font-black">{pick(p, "name", locale)}</h1>
            <p className="mt-3 text-white/85 text-lg">{pick(p, "short", locale)}</p>
            {pick(p, "duration", locale) && (
              <p className="mt-4 inline-flex items-center gap-2 badge bg-white/15 text-white px-4 py-1.5 text-sm">
                <Clock className="size-4" /> {t("w.duration")}: {pick(p, "duration", locale)}
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="card p-6 md:p-10 mt-8">
        <h2 className="text-2xl font-black mb-4">{t("p.details")}</h2>
        <RichText text={pick(p, "description", locale) || pick(p, "short", locale)} />
        <Link href={`/apply?program=${p.id}`} className="btn-primary mt-8 px-8 py-3.5">{t("p.apply")}</Link>
      </div>
    </div>
  );
}
