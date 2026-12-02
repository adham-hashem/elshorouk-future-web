import Link from "next/link";
import { Mail, MapPin, Phone, Clock, MessageCircle } from "lucide-react";
import { Facebook, Instagram, Linkedin, Youtube, Tiktok } from "@/components/brand-icons";
import { getI18n } from "@/lib/i18n-server";
import { getSession } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { SiteNav } from "@/components/site-nav";
import { pick } from "@/lib/utils";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { t, locale, settings } = await getI18n();
  const [session, pages] = await Promise.all([
    getSession(),
    admin().from("pages").select("slug,title_ar,title_en").eq("published", true).eq("show_in_nav", true).order("sort_order"),
  ]);
  const s = settings.site;
  const items = [
    ...settings.nav.items.map((i) => ({ label: pick(i as any, "label", locale), href: i.href })),
    ...((pages.data ?? []) as any[]).map((p) => ({ label: pick(p, "title", locale), href: `/p/${p.slug}` })),
  ];
  const name = locale === "ar" ? s.name_ar : s.name_en;
  const socials = [
    { href: s.facebook, I: Facebook },
    { href: s.instagram, I: Instagram },
    { href: s.youtube, I: Youtube },
    { href: s.linkedin, I: Linkedin },
    { href: s.tiktok, I: Tiktok },
  ].filter((x) => x.href);

  return (
    <>
      <SiteNav items={items} siteName={name} logo={s.logo_url} account={session ? (session.profile.role === "student" ? "student" : "staff") : null} />
      <main className="min-h-[60vh]">{children}</main>
      <footer className="mt-24 bg-slate-950 text-slate-300">
        <div className="h-1 bg-gradient-to-l from-primary via-secondary to-accent" />
        <div className="mx-auto max-w-7xl px-4 py-14 grid gap-10 md:grid-cols-3">
          <div>
            <p className="text-white font-black text-lg mb-3">{name}</p>
            <p className="text-sm leading-7 text-slate-400">{pick(s as any, "footer_about", locale)}</p>
            {socials.length > 0 && (
              <div className="flex gap-2 mt-5">
                {socials.map(({ href, I }) => (
                  <a key={href} href={href} target="_blank" rel="noreferrer" className="size-10 rounded-xl bg-white/5 hover:bg-primary grid place-items-center transition">
                    <I className="size-5" />
                  </a>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="text-white font-black mb-3">{t("w.quick_links")}</p>
            <ul className="space-y-2 text-sm">
              {items.map((i) => (
                <li key={i.href + i.label}>
                  <Link href={i.href} className="hover:text-secondary transition">{i.label}</Link>
                </li>
              ))}
              <li><Link href="/login" className="hover:text-secondary transition">{t("w.portal")}</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-white font-black mb-3">{t("w.contact_us")}</p>
            <ul className="space-y-3 text-sm">
              {s.phone && <li className="flex gap-2 items-center"><Phone className="size-4 text-secondary" /><a href={`tel:${s.phone}`} dir="ltr">{s.phone}</a>{s.phone2 && <> · <a href={`tel:${s.phone2}`} dir="ltr">{s.phone2}</a></>}</li>}
              {s.email && <li className="flex gap-2 items-center"><Mail className="size-4 text-secondary" /><a href={`mailto:${s.email}`}>{s.email}</a></li>}
              {pick(s as any, "address", locale) && <li className="flex gap-2"><MapPin className="size-4 text-secondary shrink-0 mt-1" />{pick(s as any, "address", locale)}</li>}
              {pick(s as any, "hours", locale) && <li className="flex gap-2 items-center"><Clock className="size-4 text-secondary" />{pick(s as any, "hours", locale)}</li>}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 py-5 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} {name} — {t("w.rights")}
        </div>
      </footer>
      {s.whatsapp && (
        <a
          href={`https://wa.me/${s.whatsapp.replace(/\D/g, "")}`}
          target="_blank"
          rel="noreferrer"
          title={t("w.whatsapp")}
          className="fixed bottom-5 end-5 z-40 size-14 rounded-full bg-[#25D366] text-white grid place-items-center shadow-xl hover:scale-110 transition"
        >
          <MessageCircle className="size-7" />
        </a>
      )}
    </>
  );
}
