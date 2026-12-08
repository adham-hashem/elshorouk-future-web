export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export type Locale = "ar" | "en";

export function money(n: number | string | null | undefined, locale: Locale, currency?: string) {
  const v = Number(n ?? 0);
  const s = new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(v);
  return currency ? `${s} ${currency}` : s;
}

export function fmtDate(d: string | Date | null | undefined, locale: Locale, withTime = false) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

export function hexToRgb(hex: string, fallback = "0 0 0") {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec((hex || "").trim());
  if (!m) return fallback;
  return `${parseInt(m[1], 16)} ${parseInt(m[2], 16)} ${parseInt(m[3], 16)}`;
}

/** Pick the localized field: pick(obj, "title", "ar") → obj.title_ar (falls back to the other language). */
export function pick(obj: Record<string, unknown> | null | undefined, field: string, locale: Locale): string {
  if (!obj) return "";
  const a = obj[`${field}_${locale}`];
  const b = obj[`${field}_${locale === "ar" ? "en" : "ar"}`];
  return String((a as string) || (b as string) || "");
}

export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || `item-${Date.now()}`
  );
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function toNumber(v: FormDataEntryValue | null | undefined, def = 0) {
  const n = Number(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : def;
}

export function str(v: FormDataEntryValue | null | undefined) {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
}

export function ageFrom(birth: string | null | undefined) {
  if (!birth) return null;
  const b = new Date(birth);
  if (isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

/** Font size relative to the page width (794px = A4 at 96dpi), so the editor preview and the printout match. */
export const fontCqw = (pt: number) => `${(((pt * 1.3333) / 794) * 100).toFixed(3)}cqw`;
