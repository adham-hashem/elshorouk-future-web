"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Languages, Moon, Sun } from "lucide-react";
import { useI18n, useThemeMode } from "./providers";
import { fetchNotifications, markRead } from "@/app/actions/notifications";
import { cn, pick } from "@/lib/utils";

export function LangToggle({ className }: { className?: string }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  return (
    <button
      type="button"
      className={cn("btn-ghost btn-sm", className)}
      onClick={() => {
        document.cookie = `lang=${locale === "ar" ? "en" : "ar"}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
      title={t("c.language")}
    >
      <Languages className="size-4" />
      <span>{t("c.language")}</span>
    </button>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { dark, toggle } = useThemeMode();
  const { t } = useI18n();
  return (
    <button type="button" className={cn("btn-ghost btn-sm", className)} onClick={toggle} title={dark ? t("c.light") : t("c.dark")} aria-label="theme">
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

type N = { id: string; title_ar: string; title_en: string; body_ar?: string; body_en?: string; link?: string; read_at: string | null; created_at: string };

export function NotificationBell({ allHref }: { allHref: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ unread: number; items: N[] }>({ unread: 0, items: [] });
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setData((await fetchNotifications()) as any);
    } catch {}
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 30000);
    const onDoc = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => {
      clearInterval(id);
      document.removeEventListener("mousedown", onDoc);
    };
  }, [load]);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const ago = (d: string) => {
    const s = (new Date(d).getTime() - Date.now()) / 1000;
    if (Math.abs(s) < 60) return rtf.format(Math.round(s), "second");
    if (Math.abs(s) < 3600) return rtf.format(Math.round(s / 60), "minute");
    if (Math.abs(s) < 86400) return rtf.format(Math.round(s / 3600), "hour");
    return rtf.format(Math.round(s / 86400), "day");
  };

  return (
    <div className="relative" ref={box}>
      <button type="button" className="btn-ghost btn-sm relative" onClick={() => { setOpen(!open); if (!open) load(); }} aria-label={t("d.notifications")}>
        <Bell className="size-5" />
        {data.unread > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-5 h-5 px-1 grid place-items-center rounded-full bg-rose-600 text-white text-[10px] font-black ring-2 ring-surface">
            {data.unread > 99 ? "99+" : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute end-0 mt-2 w-[min(92vw,380px)] card shadow-2xl z-50 animate-fade-up overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <b>{t("d.notifications")}</b>
            {data.unread > 0 && (
              <button className="text-xs font-bold text-primary flex items-center gap-1" onClick={async () => { await markRead("all"); load(); }}>
                <CheckCheck className="size-4" /> {t("d.mark_all_read")}
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {data.items.length === 0 && <p className="p-6 text-center text-muted text-sm">{t("d.no_notifications")}</p>}
            {data.items.map((n) => (
              <button
                key={n.id}
                className={cn("w-full text-start px-4 py-3 border-b border-border/60 hover:bg-primary/5 flex gap-3", !n.read_at && "bg-primary/[0.06]")}
                onClick={async () => {
                  if (!n.read_at) await markRead(n.id);
                  setOpen(false);
                  load();
                  if (n.link) router.push(n.link);
                }}
              >
                <span className={cn("mt-1.5 size-2 rounded-full shrink-0", n.read_at ? "bg-transparent" : "bg-primary")} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold">{pick(n as any, "title", locale)}</span>
                  {pick(n as any, "body", locale) && <span className="block text-xs text-muted truncate">{pick(n as any, "body", locale)}</span>}
                  <span className="block text-[11px] text-muted mt-0.5">{ago(n.created_at)}</span>
                </span>
              </button>
            ))}
          </div>
          <Link href={allHref} onClick={() => setOpen(false)} className="block text-center text-sm font-bold text-primary py-2.5 hover:bg-primary/5">
            {t("c.view_all")}
          </Link>
        </div>
      )}
    </div>
  );
}
