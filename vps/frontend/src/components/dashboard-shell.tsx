"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Users, Inbox, Bell, Receipt, FileCheck2, Wallet, GraduationCap, CalendarRange, ListPlus,
  ShieldCheck, Settings, History, Menu, X, LogOut, Globe, UserCircle, FileText,
} from "lucide-react";
import { useI18n } from "./providers";
import { LangToggle, NotificationBell, ThemeToggle } from "./header-controls";
import { cn } from "@/lib/utils";

const ICONS = { LayoutDashboard, Users, Inbox, Bell, Receipt, FileCheck2, Wallet, GraduationCap, CalendarRange, ListPlus, ShieldCheck, Settings, History, FileText };

export type NavEntry = { href: string; label: string; icon: keyof typeof ICONS; badge?: number; group: string };

export function DashboardShell({
  nav,
  user,
  siteName,
  logo,
  children,
}: {
  nav: NavEntry[];
  user: { name: string; role: string };
  siteName: string;
  logo: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const groups = Array.from(new Set(nav.map((n) => n.group)));

  const isActive = (href: string) => (href === "/dashboard" ? path === href : path === href || path.startsWith(href + "/"));

  const sidebar = (
    <aside className="flex h-full flex-col">
      <Link href="/dashboard" className="flex items-center gap-3 px-5 h-16 border-b border-border shrink-0">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="size-9 rounded-lg object-contain" />
        ) : (
          <span className="size-9 rounded-xl bg-gradient-to-br from-primary to-secondary grid place-items-center text-white font-black">ش</span>
        )}
        <span className="font-black leading-tight text-sm">{siteName}</span>
      </Link>
      <nav className="flex-1 overflow-y-auto p-3 space-y-5">
        {groups.map((g) => (
          <div key={g}>
            <p className="px-3 mb-1.5 text-[11px] font-black uppercase tracking-wider text-muted">{g}</p>
            <div className="space-y-0.5">
              {nav.filter((n) => n.group === g).map((n) => {
                const I = ICONS[n.icon];
                const active = isActive(n.href);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                      active ? "bg-primary text-white shadow-md shadow-primary/25" : "hover:bg-primary/10 text-fg/80",
                    )}
                  >
                    <I className="size-[18px] shrink-0" />
                    <span className="flex-1">{n.label}</span>
                    {!!n.badge && (
                      <span className={cn("min-w-5 h-5 px-1.5 grid place-items-center rounded-full text-[11px] font-black", active ? "bg-white text-primary" : "bg-secondary text-slate-900")}>
                        {n.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="p-3 border-t border-border space-y-1">
        <Link href="/" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-primary/10">
          <Globe className="size-[18px]" /> {t("d.view_site")}
        </Link>
        <form action="/auth/signout" method="post">
          <button className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-rose-600 hover:bg-rose-500/10">
            <LogOut className="size-[18px]" /> {t("c.logout")}
          </button>
        </form>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen lg:ps-72">
      <div className="hidden lg:block fixed inset-y-0 start-0 w-72 bg-surface border-e border-border no-print">{sidebar}</div>
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 no-print">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 start-0 w-72 max-w-[85vw] bg-surface shadow-2xl animate-fade-up">
            <button className="absolute top-4 end-3 btn-ghost btn-sm" onClick={() => setOpen(false)}>
              <X className="size-4" />
            </button>
            {sidebar}
          </div>
        </div>
      )}
      <header className="sticky top-0 z-40 h-16 bg-surface/85 backdrop-blur border-b border-border flex items-center gap-2 px-3 sm:px-6 no-print">
        <button className="lg:hidden btn-ghost btn-sm" onClick={() => setOpen(true)} aria-label="menu">
          <Menu className="size-5" />
        </button>
        <div className="flex-1" />
        <LangToggle />
        <ThemeToggle />
        <NotificationBell allHref="/dashboard/notifications" />
        <Link href="/dashboard/profile" className="flex items-center gap-2 rounded-xl ps-2 pe-3 py-1.5 hover:bg-primary/10">
          <UserCircle className="size-7 text-primary" />
          <span className="hidden sm:block leading-tight">
            <span className="block text-sm font-bold">{user.name}</span>
            <span className="block text-[11px] text-muted">{user.role}</span>
          </span>
        </Link>
      </header>
      <main className="p-3 sm:p-6 max-w-[1500px] mx-auto">{children}</main>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-black">{title}</h1>
        {subtitle && <p className="text-muted text-sm mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 no-print">{actions}</div>}
    </div>
  );
}
