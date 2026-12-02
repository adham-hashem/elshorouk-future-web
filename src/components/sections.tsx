import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Clock, Mail, MapPin, Phone, Quote } from "lucide-react";
import type { HomeSection, SiteSettings } from "@/lib/defaults";
import { pick, type Locale } from "@/lib/utils";
import type { TFn } from "@/lib/i18n";
import { DynIcon } from "./ui";

type Program = { id: string; slug: string; icon: string; image_url: string | null; [k: string]: any };
type Ctx = { locale: Locale; t: TFn; programs: Program[]; site: SiteSettings };

const P = (d: any, f: string, l: Locale) => pick(d, f, l);

export function RichText({ text }: { text: string }) {
  const blocks = (text || "").split(/\n{2,}/);
  return (
    <div className="space-y-4 leading-8 text-fg/85">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-•]\s+/.test(l)))
          return (
            <ul key={i} className="space-y-2">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2">
                  <CheckCircle2 className="size-5 text-accent shrink-0 mt-1.5" />
                  <span>{l.replace(/^\s*[-•]\s+/, "")}</span>
                </li>
              ))}
            </ul>
          );
        if (/^#{1,3}\s/.test(b)) return <h3 key={i} className="text-2xl font-black text-fg pt-2">{b.replace(/^#+\s*/, "")}</h3>;
        return <p key={i} className="whitespace-pre-line">{b}</p>;
      })}
    </div>
  );
}

function Head({ d, locale, center = true }: { d: any; locale: Locale; center?: boolean }) {
  const title = P(d, "title", locale);
  const sub = P(d, "subtitle", locale);
  if (!title && !sub) return null;
  return (
    <div className={center ? "text-center max-w-2xl mx-auto mb-12" : "mb-8"}>
      {title && <h2 className="section-title">{title}</h2>}
      <div className={`mt-4 h-1.5 w-16 rounded-full bg-gradient-to-l from-primary to-secondary ${center ? "mx-auto" : ""}`} />
      {sub && <p className="mt-4 text-muted text-lg">{sub}</p>}
    </div>
  );
}

export function ProgramCard({ p, locale, t }: { p: Program; locale: Locale; t: TFn }) {
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;
  return (
    <Link href={`/programs/${p.slug}`} className="group card overflow-hidden flex flex-col hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10 transition duration-300">
      <div className="relative h-44 bg-gradient-to-br from-primary/90 to-primary overflow-hidden">
        {p.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image_url} alt="" className="size-full object-cover group-hover:scale-105 transition duration-500" />
        ) : (
          <>
            <div className="absolute -top-10 -end-10 size-40 rounded-full bg-secondary/40 blur-2xl" />
            <DynIcon name={p.icon} className="absolute inset-0 m-auto size-20 text-white/90" />
          </>
        )}
      </div>
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="text-xl font-black group-hover:text-primary transition">{P(p, "name", locale)}</h3>
        <p className="mt-2 text-muted text-sm leading-7 flex-1">{P(p, "short", locale)}</p>
        <div className="mt-4 flex items-center justify-between text-sm">
          {P(p, "duration", locale) ? (
            <span className="flex items-center gap-1.5 text-muted"><Clock className="size-4" />{P(p, "duration", locale)}</span>
          ) : <span />}
          <span className="flex items-center gap-1 font-bold text-primary">
            {t("w.learn_more")} <Arrow className="size-4 group-hover:translate-x-1 rtl:group-hover:-translate-x-1 transition" />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function Section({ s, ctx }: { s: HomeSection; ctx: Ctx }) {
  const { locale, t } = ctx;
  const d = s.data || {};
  const items: any[] = Array.isArray(d.items) ? d.items : [];

  switch (s.type) {
    case "hero":
      return (
        <section className="relative overflow-hidden -mt-16 md:-mt-20 pt-28 md:pt-36 pb-20 md:pb-28">
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-primary/10 via-bg to-bg" />
          <div className="absolute -z-10 top-10 end-[-10%] size-[520px] rounded-full bg-secondary/25 blur-3xl" />
          <div className="absolute -z-10 bottom-0 start-[-10%] size-[420px] rounded-full bg-primary/20 blur-3xl" />
          <div className="mx-auto max-w-7xl px-4 grid lg:grid-cols-2 gap-12 items-center">
            <div className="animate-fade-up">
              {P(d, "badge", locale) && (
                <span className="badge bg-secondary/20 text-amber-700 dark:text-secondary px-4 py-1.5 text-sm mb-6">
                  <span className="size-2 rounded-full bg-secondary animate-pulse" /> {P(d, "badge", locale)}
                </span>
              )}
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black leading-[1.25]">
                <span className="gradient-text">{P(d, "title", locale)}</span>
              </h1>
              <p className="mt-6 text-lg text-muted leading-8 max-w-xl">{P(d, "subtitle", locale)}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                {P(d, "cta1_label", locale) && <Link href={d.cta1_link || "/apply"} className="btn-primary px-7 py-3.5 text-base">{P(d, "cta1_label", locale)}</Link>}
                {P(d, "cta2_label", locale) && <Link href={d.cta2_link || "/programs"} className="btn-outline px-7 py-3.5 text-base">{P(d, "cta2_label", locale)}</Link>}
              </div>
            </div>
            <div className="relative">
              {d.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={d.image} alt="" className="w-full aspect-[4/3] object-cover rounded-[2rem] shadow-2xl shadow-primary/20" />
              ) : (
                <div className="relative aspect-[4/3] rounded-[2rem] bg-gradient-to-br from-primary to-indigo-900 shadow-2xl shadow-primary/30 overflow-hidden">
                  <div className="absolute top-8 end-8 size-40 rounded-full bg-secondary blur-2xl opacity-70" />
                  {ctx.programs.length === 0 && (
                    <div className="absolute inset-0 grid place-items-center text-white">
                      <DynIcon name="GraduationCap" className="size-32 opacity-90" />
                    </div>
                  )}
                  <div className="absolute inset-0 grid grid-cols-2 gap-4 p-8 content-center">
                    {ctx.programs.slice(0, 4).map((p) => (
                      <div key={p.id} className="rounded-2xl bg-white/10 backdrop-blur p-4 text-white border border-white/15">
                        <DynIcon name={p.icon} className="size-8 text-secondary" />
                        <p className="mt-2 font-bold text-sm">{P(p, "name", locale)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      );

    case "stats":
      return (
        <section className="mx-auto max-w-7xl px-4 -mt-6 relative z-10">
          <div className="card p-6 md:p-8 grid grid-cols-2 md:grid-cols-4 gap-6 shadow-xl shadow-primary/5">
            {items.map((it, i) => (
              <div key={i} className="text-center">
                <p className="text-3xl md:text-4xl font-black gradient-text" dir="ltr">{it.value}</p>
                <p className="mt-1 text-muted font-semibold">{P(it, "label", locale)}</p>
              </div>
            ))}
          </div>
        </section>
      );

    case "programs":
      return (
        <section id="programs" className="mx-auto max-w-7xl px-4 pt-24">
          <Head d={d} locale={locale} />
          {ctx.programs.length === 0 ? (
            <p className="text-center text-muted">{t("p.none")}</p>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {ctx.programs.map((p) => <ProgramCard key={p.id} p={p} locale={locale} t={t} />)}
            </div>
          )}
        </section>
      );

    case "features":
      return (
        <section className="mx-auto max-w-7xl px-4 pt-24">
          <Head d={d} locale={locale} />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {items.map((it, i) => (
              <div key={i} className="card p-6 hover:border-primary/40 transition group">
                <div className="size-14 rounded-2xl bg-gradient-to-br from-primary/15 to-secondary/20 grid place-items-center group-hover:scale-110 transition">
                  <DynIcon name={it.icon} className="size-7 text-primary" />
                </div>
                <h3 className="mt-4 font-black text-lg">{P(it, "title", locale)}</h3>
                <p className="mt-2 text-muted text-sm leading-7">{P(it, "text", locale)}</p>
              </div>
            ))}
          </div>
        </section>
      );

    case "about":
    case "text":
      return (
        <section id={s.type === "about" ? "about" : s.id} className="mx-auto max-w-7xl px-4 pt-24">
          <div className={`grid gap-10 items-center ${d.image ? "lg:grid-cols-2" : ""}`}>
            {d.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.image} alt="" className="w-full rounded-[2rem] object-cover aspect-[4/3] shadow-xl" />
            )}
            <div className={d.image ? "" : "max-w-3xl mx-auto"}>
              <Head d={d} locale={locale} center={!d.image} />
              <RichText text={P(d, "text", locale)} />
              {items.length > 0 && (
                <ul className="mt-6 grid sm:grid-cols-2 gap-3">
                  {items.map((it, i) => (
                    <li key={i} className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="size-5 text-accent shrink-0" /> {P(it, "text", locale)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      );

    case "testimonials":
      return (
        <section className="mx-auto max-w-7xl px-4 pt-24">
          <Head d={d} locale={locale} />
          <div className="grid md:grid-cols-3 gap-5">
            {items.map((it, i) => (
              <figure key={i} className="card p-6">
                <Quote className="size-8 text-secondary" />
                <blockquote className="mt-3 leading-8 text-fg/85">{P(it, "text", locale)}</blockquote>
                <figcaption className="mt-4 font-black">{P(it, "name", locale)}</figcaption>
                <p className="text-sm text-muted">{P(it, "role", locale)}</p>
              </figure>
            ))}
          </div>
        </section>
      );

    case "faq":
      return (
        <section className="mx-auto max-w-3xl px-4 pt-24">
          <Head d={d} locale={locale} />
          <div className="space-y-3">
            {items.map((it, i) => (
              <details key={i} className="card p-5 group">
                <summary className="flex items-center justify-between cursor-pointer font-bold list-none">
                  {P(it, "q", locale)}
                  <ChevronDown className="size-5 text-primary group-open:rotate-180 transition" />
                </summary>
                <p className="mt-3 text-muted leading-7">{P(it, "a", locale)}</p>
              </details>
            ))}
          </div>
        </section>
      );

    case "cta":
      return (
        <section className="mx-auto max-w-7xl px-4 pt-24">
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-primary to-indigo-900 p-10 md:p-16 text-white text-center">
            <div className="absolute -top-20 -start-20 size-72 rounded-full bg-secondary/40 blur-3xl" />
            <div className="absolute -bottom-20 -end-20 size-72 rounded-full bg-accent/30 blur-3xl" />
            <h2 className="relative text-3xl md:text-5xl font-black">{P(d, "title", locale)}</h2>
            <p className="relative mt-4 text-white/85 text-lg">{P(d, "subtitle", locale)}</p>
            {P(d, "button_label", locale) && (
              <Link href={d.button_link || "/apply"} className="relative mt-8 btn bg-secondary text-slate-900 hover:bg-white px-8 py-3.5 text-base">
                {P(d, "button_label", locale)}
              </Link>
            )}
          </div>
        </section>
      );

    case "contact": {
      const site = ctx.site;
      const rows = [
        site.phone && { I: Phone, v: [site.phone, site.phone2].filter(Boolean).join(" · "), href: `tel:${site.phone}`, ltr: true },
        site.email && { I: Mail, v: site.email, href: `mailto:${site.email}` },
        P(site, "address", locale) && { I: MapPin, v: P(site, "address", locale) },
        P(site, "hours", locale) && { I: Clock, v: P(site, "hours", locale) },
      ].filter(Boolean) as { I: any; v: string; href?: string; ltr?: boolean }[];
      return (
        <section id="contact" className="mx-auto max-w-7xl px-4 pt-24">
          <Head d={d} locale={locale} />
          <div className={`grid gap-6 ${site.map_embed ? "lg:grid-cols-2" : ""}`}>
            <div className="grid sm:grid-cols-2 gap-4 content-start">
              {rows.map(({ I, v, href, ltr }, i) => (
                <div key={i} className="card p-5 flex gap-4 items-start">
                  <span className="size-12 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0"><I className="size-6" /></span>
                  {href ? <a href={href} dir={ltr ? "ltr" : undefined} className="font-bold mt-2.5 break-all">{v}</a> : <p className="font-bold mt-2.5">{v}</p>}
                </div>
              ))}
              <Link href="/apply" className="btn-primary sm:col-span-2 py-3.5">{t("w.apply")}</Link>
            </div>
            {site.map_embed && (
              <iframe src={site.map_embed} className="w-full min-h-80 rounded-2xl border border-border" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            )}
          </div>
        </section>
      );
    }
    default:
      return null;
  }
}
