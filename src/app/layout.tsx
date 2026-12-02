import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { getI18n } from "@/lib/i18n-server";
import { hexToRgb } from "@/lib/utils";
import { I18nProvider, ToastProvider } from "@/components/providers";

const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { settings, locale } = await getI18n();
  const s = settings.site;
  return {
    title: { default: locale === "ar" ? s.name_ar : s.name_en, template: `%s | ${locale === "ar" ? s.name_ar : s.name_en}` },
    description: locale === "ar" ? s.tagline_ar : s.tagline_en,
    icons: s.logo_url ? { icon: s.logo_url } : undefined,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, dir, messages, settings } = await getI18n();
  const th = settings.theme;
  const css = `:root{--primary:${hexToRgb(th.primary)};--secondary:${hexToRgb(th.secondary)};--accent:${hexToRgb(th.accent)};--radius:${Number(th.radius) || 14}px;--bg:${hexToRgb(th.light_bg)};--surface:${hexToRgb(th.light_surface)};--fg:${hexToRgb(th.light_fg)}}.dark{--bg:${hexToRgb(th.dark_bg)};--surface:${hexToRgb(th.dark_surface)};--fg:${hexToRgb(th.dark_fg)}}`;
  const themeScript = `(function(){try{var s=localStorage.getItem('theme');var d=s?s==='dark':${
    th.default_mode === "dark" ? "true" : th.default_mode === "light" ? "false" : "window.matchMedia('(prefers-color-scheme: dark)').matches"
  };if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;
  const currency = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;

  return (
    <html lang={locale} dir={dir} className={cairo.variable} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans">
        <I18nProvider locale={locale} messages={messages} currency={currency}>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
