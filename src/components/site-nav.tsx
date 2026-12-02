"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, LogIn, LayoutDashboard } from "lucide-react";
import { LangToggle, ThemeToggle } from "./header-controls";
import { useI18n } from "./providers";
import { cn } from "@/lib/utils";

export function SiteNav({
  items,
  siteName,
  logo,
  account,
}: {
  items: { label: string; href: string }[];
  siteName: string;
  logo: string;
  account: "staff" | "student" | null;
}) {
  const { t } = useI18n();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 10);
    f();
    window.addEventListener("scroll", f);
    return () => window.removeEventListener("scroll", f);
  }, []);
  useEffect(() => setOpen(false), [path]);

  const accountBtn =
    account === "staff" ? (
      <Link href="/dashboard" className="btn-primary btn-sm"><LayoutDashboard className="size-4" />{t("w.dashboard")}</Link>
    ) : account === "student" ? (
      <Link href="/portal" className="btn-primary btn-sm"><LayoutDashboard className="size-4" />{t("w.portal")}</Link>
    ) : (
      <Link href="/login" className="btn-outline btn-sm"><LogIn className="size-4" />{t("c.login")}</Link>
    );

  return (
    <header className={cn("sticky top-0 z-40 transition-all", scrolled ? "bg-surface/85 backdrop-blur-md shadow-sm border-b border-border" : "bg-transparent")}>
      <div className="mx-auto max-w-7xl px-4 h-16 md:h-20 flex items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5 font-black shrink-0">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={siteName} className="h-10 md:h-12 w-auto object-contain" />
          ) : (
            <span className="size-10 rounded-xl bg-gradient-to-br from-primary to-secondary grid place-items-center text-white text-lg">☀</span>
          )}
          <span className="text-sm md:text-base leading-tight max-w-[180px] md:max-w-none">{siteName}</span>
        </Link>
        <nav className="hidden lg:flex items-center gap-1 mx-auto">
          {items.map((i) => (
            <Link
              key={i.href + i.label}
              href={i.href}
              className={cn("px-3.5 py-2 rounded-xl text-sm font-bold transition hover:bg-primary/10 hover:text-primary", path === i.href && "text-primary bg-primary/10")}
            >
              {i.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto lg:ms-0 flex items-center gap-1">
          <LangToggle className="hidden sm:inline-flex" />
          <ThemeToggle />
          <span className="hidden sm:block">{accountBtn}</span>
          <button className="lg:hidden btn-ghost btn-sm" onClick={() => setOpen(!open)} aria-label="menu">
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="lg:hidden border-t border-border bg-surface px-4 py-3 space-y-1 animate-fade-up">
          {items.map((i) => (
            <Link key={i.href + i.label} href={i.href} className="block px-3 py-2.5 rounded-xl font-bold hover:bg-primary/10">
              {i.label}
            </Link>
          ))}
          <div className="flex items-center gap-2 pt-2">
            <LangToggle />
            {accountBtn}
          </div>
        </div>
      )}
    </header>
  );
}
