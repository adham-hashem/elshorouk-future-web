"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { makeT, type Messages, type TFn } from "@/lib/i18n";
import type { Locale } from "@/lib/utils";

type Ctx = { locale: Locale; t: TFn; dir: "rtl" | "ltr"; currency: string };
const I18nCtx = createContext<Ctx | null>(null);

export function I18nProvider({
  locale,
  messages,
  currency,
  children,
}: {
  locale: Locale;
  messages: Messages;
  currency: string;
  children: React.ReactNode;
}) {
  const value = useMemo<Ctx>(
    () => ({ locale, t: makeT(messages), dir: locale === "ar" ? "rtl" : "ltr", currency }),
    [locale, messages, currency],
  );
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const c = useContext(I18nCtx);
  if (!c) throw new Error("useI18n outside provider");
  return c;
}

// ---------------- Toasts ----------------
type Toast = { id: number; text: string; kind: "ok" | "err" };
const ToastCtx = createContext<(text: string, kind?: "ok" | "err") => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, text, kind }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 inset-x-0 z-[100] flex flex-col items-center gap-2 px-4 pointer-events-none print:hidden">
        {items.map((x) => (
          <div
            key={x.id}
            className={`pointer-events-auto animate-fade-up rounded-xl px-4 py-3 text-sm font-semibold shadow-lg text-white ${
              x.kind === "ok" ? "bg-emerald-600" : "bg-rose-600"
            }`}
          >
            {x.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

// ---------------- Theme ----------------
export function useThemeMode() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
    setDark(next);
  };
  return { dark, toggle };
}
