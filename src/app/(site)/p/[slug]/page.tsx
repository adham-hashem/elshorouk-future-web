import { notFound } from "next/navigation";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { RichText } from "@/components/sections";
import { pick } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const { data } = await admin().from("pages").select("*").eq("slug", decodeURIComponent(slug)).eq("published", true).maybeSingle();
  return data as any;
}

export async function generateMetadata({ params }: Props) {
  const { locale } = await getI18n();
  const p = await load((await params).slug);
  return { title: p ? pick(p, "title", locale) : "" };
}

export default async function CmsPage({ params }: Props) {
  const { locale } = await getI18n();
  const p = await load((await params).slug);
  if (!p) notFound();
  return (
    <article className="mx-auto max-w-4xl px-4 pt-10">
      <h1 className="section-title gradient-text text-center">{pick(p, "title", locale)}</h1>
      <div className="mt-4 h-1.5 w-16 mx-auto rounded-full bg-gradient-to-l from-primary to-secondary" />
      {p.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.image_url} alt="" className="mt-10 w-full rounded-[2rem] object-cover max-h-[420px]" />
      )}
      <div className="card p-6 md:p-10 mt-10">
        <RichText text={pick(p, "content", locale)} />
      </div>
    </article>
  );
}
